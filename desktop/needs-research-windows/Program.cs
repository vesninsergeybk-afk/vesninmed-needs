using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Reflection;
using System.Text;
using System.Text.Json;
using System.Security.Cryptography;

internal static class Program
{
    // Headless release gate: check the actual embedded bytes in the compiled EXE.
    private static bool VerifyRelease(string version, string sha256)
    {
        try
        {
            if (!string.Equals(version, ReleaseChannel.CurrentVersion, StringComparison.Ordinal)) return false;
            using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("VesninMed.Needs.html");
            return stream != null && string.Equals(Convert.ToHexString(SHA256.HashData(stream)), sha256, StringComparison.OrdinalIgnoreCase);
        }
        catch { return false; }
    }

    [STAThread]
    static int Main(string[] args)
    {
        if (args.Length > 0 && args[0] == "--verify-release")
            return args.Length == 3 && VerifyRelease(args[1], args[2]) ? 0 : 2;
        if (args.Length == 1 && args[0] == "--update-self-test")
        {
            try { ReleaseChannel.SelfTest(); File.WriteAllText(Path.Combine(AppContext.BaseDirectory, "update-self-test.log"), "PASS: manifest, hash, extraction, rollback preservation and invalid package rejection"); return 0; }
            catch (Exception ex) { File.WriteAllText(Path.Combine(AppContext.BaseDirectory, "update-self-test.log"), ex.ToString()); return 1; }
        }
        ApplicationConfiguration.Initialize();
        using var window = new NeedsWindow(args.Length == 1 && args[0] == "--self-test");
        Application.Run(window);
        return window.ExitCode;
    }
}

internal sealed class NeedsWindow : Form
{
    private readonly WebView2 web = new() { Dock = DockStyle.Fill };
    private readonly string profile = Path.Combine(Path.GetTempPath(), "VesninMed-Needs-Research-" + Guid.NewGuid().ToString("N"));

    private readonly bool selfTest;
    private bool closeAuthorized, closeInProgress;
    public int ExitCode { get; private set; }

    public NeedsWindow(bool selfTest)
    {
        this.selfTest = selfTest;
        ExitCode = selfTest ? 1 : 0;
        if (selfTest) File.WriteAllText(Path.Combine(AppContext.BaseDirectory, "self-test.log"), "Started\n");
        Text = "VesninMed Needs " + ReleaseChannel.CurrentVersion + " — демонстрационная редакция";
        var area = (Screen.PrimaryScreen ?? Screen.FromControl(this)).WorkingArea;
        Size = new Size(Math.Min(1280, (int)(area.Width * 0.94)), Math.Min(850, (int)(area.Height * 0.92)));
        MinimumSize = new Size(Math.Min(640, area.Width), Math.Min(480, area.Height));
        AutoScaleMode = AutoScaleMode.Dpi;
        StartPosition = FormStartPosition.CenterScreen;
        Controls.Add(web);
        var toolbar = new ToolStrip { Dock = DockStyle.Top, GripStyle = ToolStripGripStyle.Hidden, BackColor = Color.White, ForeColor = Color.FromArgb(23, 46, 59), Font = new Font("Segoe UI", 10), Padding = new Padding(10, 4, 10, 4), RenderMode = ToolStripRenderMode.System };
        var update = new ToolStripButton("Проверить обновления") { Name = "checkUpdates", DisplayStyle = ToolStripItemDisplayStyle.Text, ToolTipText = "Проверка только по вашему запросу; предыдущая версия сохраняется" };
        update.Click += (_, _) => { using var dialog = new UpdateWindow(); dialog.ShowDialog(this); };
        var versions = new ToolStripButton("Папка версий") { DisplayStyle = ToolStripItemDisplayStyle.Text };
        versions.Click += (_, _) => UpdateWindow.OpenFolder(this, UpdateWindow.DefaultRoot);
        toolbar.Items.Add(update); toolbar.Items.Add(new ToolStripSeparator()); toolbar.Items.Add(versions);
        Controls.Add(toolbar);
        Shown += async (_, _) => await LoadCalculator();
    }

    private void TraceTest(string text)
    {
        if (selfTest) File.AppendAllText(Path.Combine(AppContext.BaseDirectory, "self-test.log"), text + "\n");
    }

    private async Task LoadCalculator()
    {
        try
        {
            TraceTest("Creating WebView2 environment");
            var environment = await CoreWebView2Environment.CreateAsync(userDataFolder: profile);
            TraceTest("Runtime: " + environment.BrowserVersionString);
            await web.EnsureCoreWebView2Async(environment);
            var core = web.CoreWebView2;
            TraceTest("WebView2 initialized");
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsPasswordAutosaveEnabled = false;
            core.Settings.IsGeneralAutofillEnabled = false;
            core.Settings.IsWebMessageEnabled = false;
            core.Settings.AreHostObjectsAllowed = false;
            if (selfTest)
            {
                // Synthetic tests only: avoid a modal confirmation blocking the test runner.
                core.Settings.AreDefaultScriptDialogsEnabled = false;
                core.ScriptDialogOpening += (_, e) => { if (e.Kind == CoreWebView2ScriptDialogKind.Confirm) e.Accept(); };
            }
            // Navigation is permitted once, only for the exact embedded HTML payload.
            string? expectedNavigation = null;
            core.NavigationStarting += (_, e) =>
            {
                bool allowed = expectedNavigation != null && string.Equals(e.Uri, expectedNavigation, StringComparison.Ordinal);
                TraceTest("Navigation: embedded payload match = " + allowed);
                e.Cancel = !allowed;
                if (allowed) expectedNavigation = null;
            };
            core.NewWindowRequested += (_, e) => e.Handled = true;
            core.DownloadStarting += (_, e) => e.Cancel = true;
            core.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
            core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
            core.WebResourceRequested += (_, e) =>
            {
                if (e.Request.Uri.StartsWith("http:", StringComparison.OrdinalIgnoreCase) ||
                    e.Request.Uri.StartsWith("https:", StringComparison.OrdinalIgnoreCase) ||
                    e.Request.Uri.StartsWith("file:", StringComparison.OrdinalIgnoreCase))
                    e.Response = environment.CreateWebResourceResponse(new MemoryStream(), 403, "Blocked", "");
            };
            using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("VesninMed.Needs.html")
                ?? throw new InvalidOperationException("Встроенный калькулятор не найден.");
            using var reader = new StreamReader(stream, Encoding.UTF8);
            var html = await reader.ReadToEndAsync();
            expectedNavigation = "data:text/html;charset=utf-8;base64," + Convert.ToBase64String(Encoding.UTF8.GetBytes(html));
            if (!selfTest) { core.NavigateToString(html); return; }
            var navigation = new TaskCompletionSource<bool>();
            core.NavigationCompleted += (_, e) => { TraceTest("Navigation completed: " + e.IsSuccess + " / " + e.WebErrorStatus); navigation.TrySetResult(e.IsSuccess); };
            core.NavigateToString(html);
            if (!await navigation.Task.WaitAsync(TimeSpan.FromSeconds(30)))
                throw new InvalidOperationException("Self-test navigation failed");
            var result = await core.ExecuteScriptAsync("""
                (() => {
                    const get = k => document.getElementById(k);
                    const run = () => get('profile').requestSubmit();
                    const healthyFirst = !get('healthy').hidden && get('clinical').hidden;
                    const hf = get('healthyForm');
                    for (const [k,v] of Object.entries({age:'37',sex:'male',heightCm:'180',massKg:'75',activity:'2',scope:'yes',climate:'yes'})) hf.elements.namedItem(k).value=v;
                    hf.requestSubmit();
                    const healthyResult = !get('healthyPrint').disabled && document.querySelector('[data-healthy-result="energy"] strong')?.textContent.replace(/\s/g,'')==='2716';
                    get('healthyReset').click();get('clinicalTab').click();
                    get('demo').click();
                    const protein = () => document.querySelector('[data-nutrient="protein"] td:nth-child(2)')?.textContent;
                    const candidate = !get('print').disabled && protein()?.includes('56');
                    const potassium = get('f-observations-potassium-value');
                    potassium.value='6.1';potassium.dispatchEvent(new Event('input',{bubbles:true}));
                    const invalidated = get('report').hidden && get('print').disabled;
                    run();
                    const urgent = document.querySelector('[data-nutrient="potassium"]')?.textContent.includes('Срочно проверить результат') && protein()==='—';
                    get('reset').click();
                    const reset = get('report').hidden && get('print').disabled && potassium.value==='';
                    get('physTab').click();
                    return {healthyFirst, healthyResult, candidate, invalidated, urgent, reset, physiology:!get('phys').hidden && !!get('physFrame').getAttribute('srcdoc')};
                })()
                """);
            TraceTest("JS result: " + result);
            using var json = JsonDocument.Parse(result);
            if (json.RootElement.ValueKind != JsonValueKind.Object || !new[] { "healthyFirst", "healthyResult", "candidate", "invalidated", "urgent", "reset", "physiology" }.All(key => json.RootElement.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.True))
                throw new InvalidOperationException("Research self-test failed: " + result);
            // The offline browser test also exercises calculations inside the
            // isolated physiological frame; the host checks its presence.
            await core.ExecuteScriptAsync("document.getElementById('clinicalTab').click()");
            // Exercise a real resizable host and zoomed WebView2, not just a desktop-sized browser.
            foreach (var size in new[] { new Size(780, 600), new Size(1050, 720), new Size(1280, 800) })
            {
                Size = size;
                foreach (var zoom in new[] { 1.0, 1.25, 1.5, 2.0 })
                {
                    web.ZoomFactor = zoom;
                    await Task.Delay(150);
                    var layout = await core.ExecuteScriptAsync("JSON.stringify({width:innerWidth, scroll:document.documentElement.scrollWidth, button:document.querySelector('#calculate').getBoundingClientRect().width})");
                    var decoded = JsonSerializer.Deserialize<string>(layout);
                    using var state = JsonDocument.Parse(decoded ?? "{}");
                    var x = state.RootElement;
                    if (x.GetProperty("scroll").GetDouble() > x.GetProperty("width").GetDouble() + 1 || x.GetProperty("button").GetDouble() < 24)
                        throw new InvalidOperationException("Self-test layout failed: " + decoded);
                    TraceTest("Layout " + size + " zoom " + zoom + ": " + decoded);
                }
            }
            ExitCode = 0;
            Close();
        }
        catch (Exception ex)
        {
            ExitCode = 1;
            if (selfTest) { TraceTest(ex.ToString()); Close(); return; }
            MessageBox.Show(this, "Не удалось открыть калькулятор. Проверьте наличие Microsoft Edge WebView2 Runtime.\n\n" + ex.Message,
                "VesninMed", MessageBoxButtons.OK, MessageBoxIcon.Error);
            closeAuthorized = true;
            Close();
        }
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (selfTest || closeAuthorized || e.CloseReason != CloseReason.UserClosing || web.CoreWebView2 == null)
        {
            base.OnFormClosing(e);
            return;
        }
        e.Cancel = true;
        base.OnFormClosing(e);
        if (!closeInProgress) _ = ConfirmCloseAsync();
    }

    private async Task ConfirmCloseAsync()
    {
        closeInProgress = true;
        try
        {
            bool edited = true; // If the host cannot read the guard, do not silently discard input.
            try
            {
                string result = await web.CoreWebView2.ExecuteScriptAsync("typeof hasEditedInput === 'function' ? hasEditedInput() : false")
                    .WaitAsync(TimeSpan.FromSeconds(3));
                edited = result != "false";
            }
            catch { }
            if (IsDisposed || Disposing) return;
            if (edited && MessageBox.Show(this, "Закрыть программу? Введённые сведения и отчёты не сохраняются.", "VesninMed",
                MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) != DialogResult.Yes) return;
            if (IsDisposed || Disposing || !IsHandleCreated) return;
            closeAuthorized = true;
            BeginInvoke((Action)Close);
        }
        catch (InvalidOperationException) { closeAuthorized = false; }
        finally { closeInProgress = false; }
    }

    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        web.Dispose();
        try { Directory.Delete(profile, true); } catch { /* Runtime may still be releasing file locks. */ }
        base.OnFormClosed(e);
    }
}