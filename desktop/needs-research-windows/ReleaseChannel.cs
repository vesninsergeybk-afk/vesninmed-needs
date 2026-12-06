using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

internal sealed record ReleaseEntry(string Version, string Commit, string Sha256, long Size, string HtmlSha256, string Notes)
{
    public System.Version Number => System.Version.Parse(Version);
    public Uri Package => new("https://vesninmed.ru/downloads/needs/" + Version + "/VesninMed-Needs-" + Version + "-Windows-x64.zip");
}
internal sealed record ReleaseManifest(string Latest, IReadOnlyList<ReleaseEntry> Releases);

internal static class ReleaseChannel
{
    internal const long MaxArchive = 100L * 1024 * 1024;
    private const long MaxExpanded = 512L * 1024 * 1024;
    private static readonly Uri ManifestUri = new("https://vesninmed.ru/downloads/needs/releases.json");
    internal static string CurrentVersion => (Assembly.GetExecutingAssembly().GetName().Version ?? new Version(0, 0, 0)).ToString(3);
    private static readonly Regex Semver = new(@"^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\z", RegexOptions.CultureInvariant);
    private static readonly Regex Hex64 = new(@"^[a-f0-9]{64}\z", RegexOptions.CultureInvariant);
    private static readonly Regex Hex40 = new(@"^[a-f0-9]{40}\z", RegexOptions.CultureInvariant);
    private static HttpClient NewClient() => new(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false, AutomaticDecompression = DecompressionMethods.None }) { Timeout = TimeSpan.FromMinutes(5) };

    private static void ValidateEntry(ReleaseEntry entry)
    {
        if (!Semver.IsMatch(entry.Version) || !Hex40.IsMatch(entry.Commit) ||
            !Hex64.IsMatch(entry.Sha256) || !Hex64.IsMatch(entry.HtmlSha256) ||
            entry.Size <= 0 || entry.Size > MaxArchive || entry.Notes == null)
            throw new InvalidDataException("Некорректная запись о выпуске.");
        int noteLength = 0;
        foreach (var rune in entry.Notes.EnumerateRunes())
            if (++noteLength > 2000) throw new InvalidDataException("Слишком длинное описание выпуска.");
    }

    internal static ReleaseManifest ParseManifest(string text)
    {
        if (Encoding.UTF8.GetByteCount(text) > 65536) throw new InvalidDataException("Слишком большой каталог версий.");
        using var doc = JsonDocument.Parse(text, new JsonDocumentOptions { MaxDepth = 8 });
        var root = doc.RootElement;
        EnsureKeys(root, "schema", "latest", "releases");
        if (root.GetProperty("schema").GetInt32() != 1) throw new InvalidDataException("Неизвестный формат каталога версий.");
        string latest = root.GetProperty("latest").GetString() ?? "";
        var rows = root.GetProperty("releases");
        if (!Semver.IsMatch(latest) || rows.ValueKind != JsonValueKind.Array || rows.GetArrayLength() is < 1 or > 64)
            throw new InvalidDataException("Некорректный каталог версий.");
        var entries = new List<ReleaseEntry>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var row in rows.EnumerateArray())
        {
            EnsureKeys(row, "version", "commit", "sha256", "size", "htmlSha256", "notes");
            string v = row.GetProperty("version").GetString() ?? "", commit = row.GetProperty("commit").GetString() ?? "";
            string hash = row.GetProperty("sha256").GetString() ?? "", htmlHash = row.GetProperty("htmlSha256").GetString() ?? "";
            string notes = row.GetProperty("notes").GetString() ?? throw new InvalidDataException("Отсутствует описание выпуска.");
            long size = row.GetProperty("size").GetInt64();
            var entry = new ReleaseEntry(v, commit, hash, size, htmlHash, notes);
            ValidateEntry(entry);
            if (!seen.Add(v)) throw new InvalidDataException("Повторная версия в каталоге.");
            entries.Add(entry);
        }
        if (!seen.Contains(latest)) throw new InvalidDataException("Текущая версия отсутствует в каталоге.");
        return new(latest, entries.OrderByDescending(x => x.Number).ToArray());
    }

    private static void EnsureKeys(JsonElement element, params string[] keys)
    {
        if (element.ValueKind != JsonValueKind.Object) throw new InvalidDataException("Ожидался объект JSON.");
        var remaining = new HashSet<string>(keys, StringComparer.Ordinal);
        foreach (var p in element.EnumerateObject()) if (!remaining.Remove(p.Name)) throw new InvalidDataException("Неизвестное или повторное поле каталога.");
        if (remaining.Count != 0) throw new InvalidDataException("Не хватает обязательных полей каталога.");
    }

    internal static async Task<ReleaseManifest> CheckAsync(CancellationToken token)
    {
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(token);
        deadline.CancelAfter(TimeSpan.FromSeconds(30));
        token = deadline.Token;
        using var client = NewClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, ManifestUri);
        request.Headers.CacheControl = new CacheControlHeaderValue { NoCache = true, NoStore = true };
        using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, token);
        response.EnsureSuccessStatusCode();
        if (response.Content.Headers.ContentLength > 65536) throw new InvalidDataException("Слишком большой каталог версий.");
        using var input = await response.Content.ReadAsStreamAsync(token);
        using var buffer = new MemoryStream();
        await CopyLimited(input, buffer, 65536, token);
        return ParseManifest(new UTF8Encoding(false, true).GetString(buffer.ToArray()));
    }

    private static async Task CopyLimited(Stream from, Stream to, long limit, CancellationToken token)
    {
        var buffer = new byte[65536]; long count = 0;
        while (true)
        {
            token.ThrowIfCancellationRequested();
            int read = await from.ReadAsync(buffer.AsMemory(), token);
            if (read == 0) break;
            count += read;
            if (count > limit) throw new InvalidDataException("Файл превышает заявленный размер.");
            await to.WriteAsync(buffer.AsMemory(0, read), token);
        }
    }

    internal static async Task<string> DownloadAsync(ReleaseEntry entry, string root, CancellationToken token)
    {
        ValidateEntry(entry);
        token.ThrowIfCancellationRequested();
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(token);
        deadline.CancelAfter(TimeSpan.FromMinutes(5));
        token = deadline.Token;
        root = Path.GetFullPath(root);
        if (!Directory.Exists(root)) throw new DirectoryNotFoundException("Выберите существующую папку.");
        string final = Path.Combine(root, "VesninMed-Needs-" + entry.Version);
        if (Directory.Exists(final) || File.Exists(final)) throw new IOException("Эта папка версии уже существует. Программа не перезаписывает её.");
        string archive = Path.Combine(root, ".needs-download-" + Guid.NewGuid().ToString("N") + ".zip");
        try
        {
            using var client = NewClient();
            using var response = await client.GetAsync(entry.Package, HttpCompletionOption.ResponseHeadersRead, token);
            response.EnsureSuccessStatusCode();
            if (response.Content.Headers.ContentLength is long length && length != entry.Size) throw new InvalidDataException("Размер файла не совпадает с каталогом.");
            using (var input = await response.Content.ReadAsStreamAsync(token))
            using (var output = new FileStream(archive, FileMode.CreateNew, FileAccess.Write, FileShare.None, 65536, true))
                await CopyLimited(input, output, entry.Size, token);
            return await Task.Run(() => ExtractVerified(archive, root, entry, token), token);
        }
        finally { try { File.Delete(archive); } catch { } }
    }

    internal static string ExtractVerified(string archive, string root, ReleaseEntry entry, CancellationToken token)
    {
        ValidateEntry(entry);
        token.ThrowIfCancellationRequested();
        root = Path.GetFullPath(root);
        string final = Path.Combine(root, "VesninMed-Needs-" + entry.Version);
        if (Directory.Exists(final) || File.Exists(final)) throw new IOException("Версия уже существует. Перезапись запрещена.");
        using var file = new FileStream(archive, FileMode.Open, FileAccess.Read, FileShare.Read);
        if (file.Length != entry.Size || !string.Equals(Convert.ToHexString(SHA256.HashData(file)), entry.Sha256, StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("Контрольная сумма SHA-256 или размер не совпадают. Файл отклонён.");
        token.ThrowIfCancellationRequested();
        file.Position = 0;
        using var zip = new ZipArchive(file, ZipArchiveMode.Read, false);
        if (zip.Entries.Count is < 2 or > 4096) throw new InvalidDataException("Некорректное число файлов.");
        string stage = Path.Combine(root, ".needs-stage-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(stage);
        try
        {
            long expanded = 0;
            var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var files = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var directories = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var item in zip.Entries)
            {
                token.ThrowIfCancellationRequested();
                string relative = item.FullName;
                bool directory = relative.EndsWith("/", StringComparison.Ordinal);
                if (directory) relative = relative[..^1];
                var parts = relative.Split('/');
                if (relative.Length > 230 || parts.Any(UnsafePart) || ((item.ExternalAttributes >> 16) & 0xF000) == 0xA000 ||
                    (item.ExternalAttributes & 0x400) != 0 || !seen.Add(relative))
                    throw new InvalidDataException("Недопустимый путь или тип файла в архиве.");
                for (int i = 1; i < parts.Length; i++)
                {
                    string parent = string.Join("/", parts, 0, i);
                    if (files.Contains(parent)) throw new InvalidDataException("Файл совпадает с родительским каталогом.");
                    directories.Add(parent);
                }
                if (directory)
                {
                    if (item.Length != 0 || files.Contains(relative)) throw new InvalidDataException("Некорректная запись каталога.");
                    directories.Add(relative);
                }
                else
                {
                    if (directories.Contains(relative)) throw new InvalidDataException("Имя файла совпадает с каталогом.");
                    files.Add(relative);
                }
                string target = Path.GetFullPath(Path.Combine(stage, relative.Replace('/', Path.DirectorySeparatorChar)));
                if (!target.StartsWith(stage + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException("Путь выходит за пределы папки версии.");
                expanded = checked(expanded + item.Length);
                if (expanded > MaxExpanded) throw new InvalidDataException("Архив слишком велик после распаковки.");
                if (directory) { Directory.CreateDirectory(target); continue; }
                Directory.CreateDirectory(Path.GetDirectoryName(target)!);
                using var input = item.Open();
                using var output = new FileStream(target, FileMode.CreateNew, FileAccess.Write, FileShare.None);
                CopyLimited(input, output, item.Length, token).GetAwaiter().GetResult();
                if (output.Length != item.Length) throw new InvalidDataException("Файл распакован не полностью.");
            }
            token.ThrowIfCancellationRequested();
            string stamp = Path.Combine(stage, "portable-release.json");
            if (!File.Exists(Path.Combine(stage, "VesninMed-Needs-Research.exe")) || !File.Exists(stamp) || new FileInfo(stamp).Length > 8192)
                throw new InvalidDataException("Отсутствуют обязательные файлы программы.");
            using var doc = JsonDocument.Parse(File.ReadAllText(stamp));
            EnsureKeys(doc.RootElement, "version", "commit", "htmlSha256");
            if (doc.RootElement.GetProperty("version").GetString() != entry.Version || doc.RootElement.GetProperty("commit").GetString() != entry.Commit ||
                doc.RootElement.GetProperty("htmlSha256").GetString() != entry.HtmlSha256)
                throw new InvalidDataException("Маркировка версии не совпадает с каталогом.");
            // This is the commit point. Cancellation before it must leave the old version intact.
            token.ThrowIfCancellationRequested();
            Directory.Move(stage, final);
            return final;
        }
        finally { try { if (Directory.Exists(stage)) Directory.Delete(stage, true); } catch { } }
    }

    private static bool UnsafePart(string part)
    {
        if (string.IsNullOrEmpty(part) || part == "." || part == ".." || part.EndsWith(' ') || part.EndsWith('.') ||
            part.Any(c => c < 32 || "<>:\"\\|?*".Contains(c))) return true;
        string stem = part.Split('.')[0].ToUpperInvariant();
        return stem is "CON" or "PRN" or "AUX" or "NUL" || Regex.IsMatch(stem, @"^(COM|LPT)[1-9¹²³]$");
    }

    internal static void SelfTest()
    {
        string root = Path.Combine(Path.GetTempPath(), "Needs-update-test-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(root);
        string old = Path.Combine(root, "VesninMed-Needs-0.8.6"); Directory.CreateDirectory(old);
        File.WriteAllText(Path.Combine(old, "old.txt"), "preserve");
        string commit = new('a', 40), html = new('b', 64);
        try
        {
            void Reject(Action action)
            {
                try { action(); } catch { return; }
                throw new InvalidOperationException("Invalid update was accepted");
            }
            ReleaseEntry Make(string name, string? unsafePath = null, bool badStamp = false, bool symlink = false)
            {
                string path = Path.Combine(root, name + ".zip");
                using (var zip = ZipFile.Open(path, ZipArchiveMode.Create))
                {
                    using (var w = new StreamWriter(zip.CreateEntry("VesninMed-Needs-Research.exe").Open())) w.Write("synthetic executable; not run");
                    using (var w = new StreamWriter(zip.CreateEntry("portable-release.json").Open()))
                        w.Write(JsonSerializer.Serialize(new { version = badStamp ? "0.8.8" : "0.8.7", commit, htmlSha256 = html }));
                    if (unsafePath != null)
                    {
                        var extra = zip.CreateEntry(unsafePath);
                        if (symlink) extra.ExternalAttributes = unchecked((int)0xA1FF0000);
                        using var w = new StreamWriter(extra.Open()); w.Write("bad");
                    }
                }
                using var f = File.OpenRead(path);
                return new("0.8.7", commit, Convert.ToHexString(SHA256.HashData(f)).ToLowerInvariant(), f.Length, html, "Демо");
            }
            var good = Make("good");
            string manifest = JsonSerializer.Serialize(new { schema = 1, latest = good.Version, releases = new[] { new { version = good.Version, commit = good.Commit, sha256 = good.Sha256, size = good.Size, htmlSha256 = good.HtmlSha256, notes = good.Notes } } });
            var parsed = ParseManifest(manifest);
            if (parsed.Latest != "0.8.7" || parsed.Releases[0].Package.Host != "vesninmed.ru") throw new Exception("Manifest or origin test");
            Reject(() => ParseManifest(manifest.Replace("\"0.8.7\"", "\"../bad\"")));
            Reject(() => ParseManifest(manifest.Replace("\"schema\":1", "\"schema\":1,\"schema\":1")));
            Reject(() => ExtractVerified(Path.Combine(root, "good.zip"), root, good with { Sha256 = new string('0', 64) }, CancellationToken.None));
            using var fixtureStream = Assembly.GetExecutingAssembly().GetManifestResourceStream("VesninMed.Needs.release-contract-cases.json")
                ?? throw new InvalidOperationException("Release contract fixtures missing");
            using var fixtures = JsonDocument.Parse(fixtureStream);
            foreach (var v in fixtures.RootElement.GetProperty("invalidVersions").EnumerateArray())
            {
                string badVersion = v.GetString()!;
                string quoted = JsonSerializer.Serialize(badVersion);
                Reject(() => ParseManifest(manifest.Replace("\"0.8.7\"", quoted)));
            }
            foreach (var h in fixtures.RootElement.GetProperty("invalidHashes").EnumerateArray())
            {
                string quoted = JsonSerializer.Serialize(h.GetString());
                Reject(() => ParseManifest(manifest.Replace(JsonSerializer.Serialize(good.Sha256), quoted)));
                Reject(() => ExtractVerified(Path.Combine(root, "good.zip"), root, good with { HtmlSha256 = h.GetString()! }, CancellationToken.None));
            }
            foreach (var note in fixtures.RootElement.GetProperty("invalidNotes").EnumerateArray())
            {
                string invalidNotes = JsonSerializer.Serialize(new { schema = 1, latest = good.Version, releases = new[] { new { version = good.Version, commit = good.Commit, sha256 = good.Sha256, size = good.Size, htmlSha256 = good.HtmlSha256, notes = note } } });
                Reject(() => ParseManifest(invalidNotes));
            }
            int unsafeIndex = 0;
            foreach (var badPath in fixtures.RootElement.GetProperty("invalidZipPaths").EnumerateArray())
            {
                string name = "bad-" + unsafeIndex++;
                var bad = Make(name, badPath.GetString());
                Reject(() => ExtractVerified(Path.Combine(root, name + ".zip"), root, bad, CancellationToken.None));
            }
            var link = Make("link", "link", symlink: true);
            Reject(() => ExtractVerified(Path.Combine(root, "link.zip"), root, link, CancellationToken.None));
            using (var cancelled = new CancellationTokenSource())
            {
                cancelled.Cancel();
                Reject(() => ExtractVerified(Path.Combine(root, "good.zip"), root, good, cancelled.Token));
                Reject(() => CopyLimited(new MemoryStream(new byte[8]), new MemoryStream(), 8, cancelled.Token).GetAwaiter().GetResult());
            }
            Reject(() => CopyLimited(new MemoryStream(new byte[9]), new MemoryStream(), 8, CancellationToken.None).GetAwaiter().GetResult());
            if (Directory.Exists(Path.Combine(root, "VesninMed-Needs-0.8.7")) ||
                Directory.EnumerateDirectories(root, ".needs-stage-*").Any())
                throw new InvalidOperationException("Rejected update left a new release or extraction folder");
            var wrong = Make("wrong", badStamp: true);
            Reject(() => ExtractVerified(Path.Combine(root, "wrong.zip"), root, wrong, CancellationToken.None));
            string installed = ExtractVerified(Path.Combine(root, "good.zip"), root, good, CancellationToken.None);
            if (!File.Exists(Path.Combine(installed, "VesninMed-Needs-Research.exe")) || File.ReadAllText(Path.Combine(old, "old.txt")) != "preserve" ||
                File.Exists(Path.Combine(root, "escape.txt"))) throw new Exception("Rollback preservation or extraction test");
            Reject(() => ExtractVerified(Path.Combine(root, "good.zip"), root, good, CancellationToken.None));
        }
        finally { Directory.Delete(root, true); }
    }
}
