using System.Diagnostics;

internal sealed class UpdateWindow : Form
{
    private readonly Label status = new() { AutoSize = true, MaximumSize = new Size(540, 0) };
    private readonly ListBox versions = new() { Dock = DockStyle.Fill, IntegralHeight = false, AccessibleName = "Опубликованные версии" };
    private readonly Button check = new() { Text = "Проверить", AutoSize = true };
    private readonly Button download = new() { Text = "Загрузить выбранную версию", AutoSize = true, Enabled = false };
    private readonly Button cancel = new() { Text = "Отменить", AutoSize = true, Enabled = false };
    private readonly Button folders = new() { Text = "Открыть папку версий", AutoSize = true };
    private readonly TextBox details = new() { Multiline = true, ReadOnly = true, ScrollBars = ScrollBars.Vertical, Dock = DockStyle.Fill, AccessibleName = "Сведения о версии" };
    private CancellationTokenSource? active;
    private ReleaseManifest? manifest;
    private bool closeAfterCancel;
    private static string? chosenRoot;
    internal static string DefaultRoot
    {
        get
        {
            if (chosenRoot != null && Directory.Exists(chosenRoot)) return chosenRoot;
            string current = Path.TrimEndingDirectorySeparator(AppContext.BaseDirectory);
            return string.Equals(Path.GetFileName(current), "VesninMed-Needs-" + ReleaseChannel.CurrentVersion, StringComparison.OrdinalIgnoreCase)
                ? Directory.GetParent(current)?.FullName ?? current : current;
        }
    }

    private sealed record Choice(ReleaseEntry Entry, string Label) { public override string ToString() => Label; }

    internal UpdateWindow()
    {
        Text = "VesninMed Needs — обновления";
        StartPosition = FormStartPosition.CenterParent;
        Size = new Size(640, 560);
        MinimumSize = new Size(520, 460);
        AutoScaleMode = AutoScaleMode.Dpi;
        Font = new Font("Segoe UI", 10);
        ForeColor = Color.FromArgb(23, 46, 59);
        BackColor = Color.White;
        foreach (var button in new[] { check, download, cancel, folders })
        {
            button.FlatStyle = FlatStyle.Flat;
            button.UseVisualStyleBackColor = false;
            button.FlatAppearance.BorderColor = Color.FromArgb(130, 148, 158);
            button.BackColor = Color.White;
            button.ForeColor = ForeColor;
            button.Padding = new Padding(8, 3, 8, 3);
            button.Margin = new Padding(0, 3, 8, 3);
            button.MinimumSize = new Size(0, 36);
        }
        versions.BorderStyle = BorderStyle.FixedSingle;
        details.BorderStyle = BorderStyle.FixedSingle;
        details.BackColor = Color.FromArgb(243, 246, 247);
        status.ForeColor = Color.FromArgb(78, 98, 110);
        var body = new TableLayoutPanel { Dock = DockStyle.Fill, Padding = new Padding(20), ColumnCount = 1, RowCount = 6 };
        body.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        body.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        body.RowStyles.Add(new RowStyle(SizeType.Percent, 48));
        body.RowStyles.Add(new RowStyle(SizeType.Percent, 52));
        body.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        body.RowStyles.Add(new RowStyle(SizeType.AutoSize));
        body.Controls.Add(new Label { Text = "Текущая версия · " + ReleaseChannel.CurrentVersion, AutoSize = true, Font = new Font("Segoe UI Semibold", 14), Margin = new Padding(0, 0, 0, 8) });
        status.Text = "По вашему запросу программа проверит каталог на vesninmed.ru. Клинические данные не передаются.";
        body.Controls.Add(status); body.Controls.Add(versions); body.Controls.Add(details);
        var actions = new FlowLayoutPanel { AutoSize = true, Dock = DockStyle.Fill, WrapContents = true };
        actions.Controls.Add(check); actions.Controls.Add(download); actions.Controls.Add(cancel); actions.Controls.Add(folders);
        body.Controls.Add(actions);
        var note = new Label { AutoSize = true, MaximumSize = new Size(540, 0), ForeColor = Color.FromArgb(78, 98, 110), Text = "Каждая версия хранится в отдельной папке. Для возврата запустите прежний EXE. Автоматического запуска нет." };
        body.Controls.Add(note);
        body.SizeChanged += (_, _) => { int width = Math.Max(100, body.ClientSize.Width - body.Padding.Horizontal - 12); status.MaximumSize = note.MaximumSize = new Size(width, 0); };
        Controls.Add(body);
        check.Click += async (_, _) => await Check();
        download.Click += async (_, _) => await Download();
        cancel.Click += (_, _) => active?.Cancel();
        folders.Click += (_, _) => OpenFolder(this, DefaultRoot);
        versions.SelectedIndexChanged += (_, _) => Selection();
        Shown += async (_, _) => await Check();
        FormClosing += (_, e) => { if (active != null) { closeAfterCancel = true; active.Cancel(); e.Cancel = true; } };
    }

    private void Busy(bool busy)
    {
        check.Enabled = !busy; versions.Enabled = !busy; cancel.Enabled = busy;
        download.Enabled = !busy && versions.SelectedItem is Choice c && c.Entry.Version != ReleaseChannel.CurrentVersion;
        download.BackColor = download.Enabled ? Color.FromArgb(21, 91, 112) : Color.FromArgb(243, 246, 247);
        download.ForeColor = download.Enabled ? Color.White : Color.FromArgb(78, 98, 110);
    }
    private void Selection()
    {
        if (versions.SelectedItem is not Choice c) { details.Text = ""; Busy(active != null); return; }
        details.Text = c.Entry.Notes + Environment.NewLine + Environment.NewLine +
            $"Размер: {c.Entry.Size / 1024d / 1024d:F1} МБ. Контрольная сумма SHA-256 будет проверена до распаковки.";
        Busy(active != null);
    }
    private async Task Check()
    {
        if (active != null) return;
        using var token = new CancellationTokenSource();
        active = token; Busy(true); versions.Items.Clear(); manifest = null;
        status.Text = "Проверяем каталог выпусков…";
        try
        {
            manifest = await ReleaseChannel.CheckAsync(token.Token);
            foreach (var entry in manifest.Releases)
            {
                string label = entry.Version + (entry.Version == manifest.Latest ? " · рекомендуемая редакция" : " · сохранённый выпуск") +
                    (entry.Version == ReleaseChannel.CurrentVersion ? " · используется сейчас" : "");
                versions.Items.Add(new Choice(entry, label));
            }
            int latest = manifest.Releases.ToList().FindIndex(x => x.Version == manifest.Latest);
            versions.SelectedIndex = latest;
            int comparison = Version.Parse(manifest.Latest).CompareTo(Version.Parse(ReleaseChannel.CurrentVersion));
            status.Text = comparison > 0 ? "Доступно обновление. Выберите версию и подтвердите загрузку." :
                comparison == 0 ? "Установлена актуальная редакция." : "Каталог рекомендует более раннюю редакцию. Возврат только по вашему решению.";
            if (!manifest.Releases.Any(x => x.Version == ReleaseChannel.CurrentVersion))
                status.Text += " Текущая версия не указана в опубликованном каталоге.";
        }
        catch (OperationCanceledException) { status.Text = token.IsCancellationRequested ? "Проверка отменена. Файлы программы не изменены." : "Не удалось получить каталог за отведённое время. Автономная работа доступна."; }
        catch { status.Text = "Не удалось получить или проверить каталог. Можно продолжить работу автономно или открыть прежнюю версию."; }
        finally { active = null; Busy(false); if (closeAfterCancel && !IsDisposed) Close(); }
    }

    private async Task Download()
    {
        if (active != null || versions.SelectedItem is not Choice choice || choice.Entry.Version == ReleaseChannel.CurrentVersion) return;
        using var folder = new FolderBrowserDialog { Description = "Выберите папку, в которой будет создана отдельная папка версии", InitialDirectory = DefaultRoot, UseDescriptionForTitle = true };
        if (folder.ShowDialog(this) != DialogResult.OK) return;
        if (MessageBox.Show(this, "Загрузить версию " + choice.Entry.Version + " (" + (choice.Entry.Size / 1024d / 1024d).ToString("F1") +
            " МБ) в отдельную папку? Текущая версия не изменится.", "Подтверждение загрузки", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return;
        using var token = new CancellationTokenSource();
        active = token; Busy(true); status.Text = "Загрузка и проверка архива…";
        try
        {
            string installed = await ReleaseChannel.DownloadAsync(choice.Entry, folder.SelectedPath, token.Token);
            chosenRoot = folder.SelectedPath;
            status.Text = "Версия загружена, SHA-256 проверен. Прежняя версия сохранена.";
            if (!closeAfterCancel && MessageBox.Show(this, "Готово. Открыть папку новой (или выбранной предыдущей) версии? Запустите EXE вручную.", "VesninMed", MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes)
                OpenFolder(this, installed);
        }
        catch (OperationCanceledException) { status.Text = token.IsCancellationRequested ? "Загрузка отменена. Текущая версия не изменена." : "Загрузка не завершена за отведённое время. Текущая версия не изменена."; }
        catch (Exception ex) { status.Text = "Загрузка не завершена. Текущая версия не изменена. " + (ex is InvalidDataException || ex is IOException ? ex.Message : "Проверьте соединение и права записи."); }
        finally { active = null; Busy(false); if (closeAfterCancel && !IsDisposed) Close(); }
    }
    internal static void OpenFolder(IWin32Window owner, string path)
    {
        try { Process.Start(new ProcessStartInfo { FileName = path, UseShellExecute = true }); }
        catch { MessageBox.Show(owner, "Не удалось открыть папку: " + path, "VesninMed", MessageBoxButtons.OK, MessageBoxIcon.Information); }
    }
}
