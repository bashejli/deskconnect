using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace DeskConnect
{
    internal static class Program
    {
        [STAThread]
        private static void Main(string[] args)
        {
            bool created;
            using (Mutex mutex = new Mutex(true, "DeskConnectAgentTray", out created))
            {
                if (!created)
                {
                    // është nisur tashmë: thjesht hap faqen e çiftimit
                    TrayApp.OpenUrl(TrayApp.PairingUrl);
                    return;
                }

                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                bool autostart = Array.IndexOf(args, "--autostart") >= 0;
                Application.Run(new TrayApp(autostart));
                GC.KeepAlive(mutex);
            }
        }
    }

    // Kur mbyllet launcher-i (edhe nga Task Manager), Windows mbyll vetë Node.js
    internal static class JobObject
    {
        [StructLayout(LayoutKind.Sequential)]
        private struct BasicLimits
        {
            public long PerProcessUserTimeLimit;
            public long PerJobUserTimeLimit;
            public uint LimitFlags;
            public UIntPtr MinimumWorkingSetSize;
            public UIntPtr MaximumWorkingSetSize;
            public uint ActiveProcessLimit;
            public UIntPtr Affinity;
            public uint PriorityClass;
            public uint SchedulingClass;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct IoCounters
        {
            public ulong ReadOperationCount;
            public ulong WriteOperationCount;
            public ulong OtherOperationCount;
            public ulong ReadTransferCount;
            public ulong WriteTransferCount;
            public ulong OtherTransferCount;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct ExtendedLimits
        {
            public BasicLimits Basic;
            public IoCounters Io;
            public UIntPtr ProcessMemoryLimit;
            public UIntPtr JobMemoryLimit;
            public UIntPtr PeakProcessMemoryUsed;
            public UIntPtr PeakJobMemoryUsed;
        }

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr CreateJobObject(IntPtr attributes, string name);

        [DllImport("kernel32.dll")]
        private static extern bool SetInformationJobObject(IntPtr job, int infoType, IntPtr info, uint size);

        [DllImport("kernel32.dll")]
        private static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);

        private static IntPtr job = IntPtr.Zero;

        public static void Attach(Process p)
        {
            try
            {
                if (job == IntPtr.Zero)
                {
                    job = CreateJobObject(IntPtr.Zero, null);
                    if (job == IntPtr.Zero) return;

                    ExtendedLimits info = new ExtendedLimits();
                    info.Basic.LimitFlags = 0x2000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
                    int size = Marshal.SizeOf(typeof(ExtendedLimits));
                    IntPtr ptr = Marshal.AllocHGlobal(size);
                    try
                    {
                        Marshal.StructureToPtr(info, ptr, false);
                        SetInformationJobObject(job, 9, ptr, (uint)size); // JobObjectExtendedLimitInformation
                    }
                    finally
                    {
                        Marshal.FreeHGlobal(ptr);
                    }
                }
                AssignProcessToJobObject(job, p.Handle);
            }
            catch
            {
            }
        }
    }

    internal sealed class TrayApp : ApplicationContext
    {
        public const string PairingUrl = "http://localhost:4455/";
        private const string HealthUrl = "http://127.0.0.1:4455/health";
        private const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";

        private readonly string baseDir;
        private readonly string nodeExe;
        private readonly string agentDir;
        private readonly string dataDir;
        private readonly string logFile;
        private readonly bool sq;
        private readonly Control ui = new Control();
        private readonly object logLock = new object();

        private NotifyIcon tray;
        private ToolStripMenuItem miAuto;
        private ToolStripMenuItem miCloud;
        private Process proc;
        private bool quitting;
        private int restarts;
        private DateTime windowStart = DateTime.UtcNow;

        public TrayApp(bool autostart)
        {
            baseDir = AppDomain.CurrentDomain.BaseDirectory;
            nodeExe = Path.Combine(Path.Combine(baseDir, "node"), "node.exe");
            agentDir = Path.Combine(baseDir, "agent");
            dataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".deskconnect");
            logFile = Path.Combine(dataDir, "agent.log");
            sq = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "sq";

            try { Directory.CreateDirectory(dataDir); } catch { }
            TrimLog();

            ui.CreateControl();
            IntPtr unused = ui.Handle;

            if (!File.Exists(nodeExe) || !File.Exists(Path.Combine(Path.Combine(agentDir, "src"), "index.js")))
            {
                MessageBox.Show(
                    S("Mungojnë file-at e Agent-it. Instalo DeskConnect përsëri.",
                      "The Agent files are missing. Please reinstall DeskConnect."),
                    "DeskConnect", MessageBoxButtons.OK, MessageBoxIcon.Error);
                Environment.Exit(1);
                return;
            }

            ContextMenuStrip menu = new ContextMenuStrip();
            menu.Items.Add(S("Hap faqen e çiftimit", "Open pairing page"), null, delegate { OpenUrl(PairingUrl); });
            menu.Items.Add(S("Hap folderin e skedarëve", "Open files folder"), null, delegate { OpenFilesFolder(); });
            menu.Items.Add(new ToolStripSeparator());

            if (HasCloudBuild())
            {
                miCloud = new ToolStripMenuItem(S("Çiftim online (nga faqja)", "Online pairing (via the website)"));
                miCloud.CheckOnClick = true;
                miCloud.Checked = !File.Exists(CloudFlag);
                miCloud.Click += delegate { ToggleCloud(); };
                menu.Items.Add(miCloud);
            }

            miAuto = new ToolStripMenuItem(S("Nise me Windows", "Start with Windows"));
            miAuto.CheckOnClick = true;
            miAuto.Checked = IsAutostart();
            miAuto.Click += delegate { SetAutostart(miAuto.Checked); };
            menu.Items.Add(miAuto);

            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(S("Rregullo lidhjen (Firewall)", "Fix connection (Firewall)"), null, delegate { FixFirewall(); });
            menu.Items.Add(S("Rinis Agent-in", "Restart the Agent"), null, delegate { RestartAgent(); });
            menu.Items.Add(S("Hap log-un", "Open log"), null, delegate { OpenLog(); });
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(S("Dil", "Exit"), null, delegate { Quit(); });

            tray = new NotifyIcon();
            tray.Icon = LoadIcon();
            tray.Text = "DeskConnect";
            tray.ContextMenuStrip = menu;
            tray.Visible = true;
            tray.DoubleClick += delegate { OpenUrl(PairingUrl); };

            StartAgent();

            if (!autostart)
            {
                Balloon(S("DeskConnect po punon në sfond (ikona pranë orës).",
                          "DeskConnect is running in the background (icon near the clock)."), ToolTipIcon.Info);
                OpenWhenReady();
            }
        }

        // ---------- Ndihmës ----------

        private string S(string albanian, string english)
        {
            return sq ? albanian : english;
        }

        private string CloudFlag
        {
            get { return Path.Combine(dataDir, "cloud-disabled.flag"); }
        }

        private static Icon LoadIcon()
        {
            try
            {
                Icon i = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                if (i != null) return i;
            }
            catch { }
            return SystemIcons.Application;
        }

        public static void OpenUrl(string url)
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo(url);
                psi.UseShellExecute = true;
                Process.Start(psi);
            }
            catch { }
        }

        private void Balloon(string text, ToolTipIcon icon)
        {
            try { tray.ShowBalloonTip(5000, "DeskConnect", text, icon); } catch { }
        }

        private void Log(string line)
        {
            try
            {
                lock (logLock)
                {
                    File.AppendAllText(logFile,
                        DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "  " + line + Environment.NewLine, Encoding.UTF8);
                }
            }
            catch { }
        }

        private void TrimLog()
        {
            try
            {
                FileInfo fi = new FileInfo(logFile);
                if (fi.Exists && fi.Length > 512 * 1024) fi.Delete();
            }
            catch { }
        }

        // ---------- Cloud ----------

        private bool HasCloudBuild()
        {
            try
            {
                string f = Path.Combine(baseDir, "cloud-url.txt");
                return File.Exists(f) && File.ReadAllText(f).Trim().Length > 0;
            }
            catch { return false; }
        }

        // "" = lër Agent-in të vendosë vetë, "off" = çaktivizuar, ndryshe adresa
        private string CloudUrl()
        {
            try
            {
                string f = Path.Combine(baseDir, "cloud-url.txt");
                if (!File.Exists(f)) return "";
                string u = File.ReadAllText(f).Trim();
                if (u.Length == 0) return "";
                if (File.Exists(CloudFlag)) return "off";
                return u;
            }
            catch { return ""; }
        }

        private void ToggleCloud()
        {
            try
            {
                if (miCloud.Checked)
                {
                    if (File.Exists(CloudFlag)) File.Delete(CloudFlag);
                }
                else
                {
                    File.WriteAllText(CloudFlag, "off");
                }
            }
            catch { }
            RestartAgent();
        }

        // ---------- Agent-i (Node.js) ----------

        private void StartAgent()
        {
            if (quitting) return;
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = nodeExe;
                psi.Arguments = "\"" + Path.Combine(Path.Combine(agentDir, "src"), "index.js") + "\"";
                psi.WorkingDirectory = agentDir;
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                psi.RedirectStandardOutput = true;
                psi.RedirectStandardError = true;
                psi.StandardOutputEncoding = Encoding.UTF8;
                psi.StandardErrorEncoding = Encoding.UTF8;
                psi.EnvironmentVariables["DESKCONNECT_TRAY"] = "1";

                string cloud = CloudUrl();
                if (cloud.Length > 0) psi.EnvironmentVariables["DESKCONNECT_CLOUD_URL"] = cloud;

                Process p = new Process();
                p.StartInfo = psi;
                p.EnableRaisingEvents = true;
                p.OutputDataReceived += delegate(object sender, DataReceivedEventArgs ev) { };
                p.ErrorDataReceived += delegate(object sender, DataReceivedEventArgs ev)
                {
                    if (ev.Data != null) Log(ev.Data);
                };
                p.Exited += OnAgentExited;
                p.Start();
                p.BeginOutputReadLine();
                p.BeginErrorReadLine();
                proc = p;
                JobObject.Attach(p);
                Log("agent started (pid " + p.Id + ")");
            }
            catch (Exception ex)
            {
                Log("start failed: " + ex.Message);
                Balloon(S("Agent-i nuk u nis. Shih log-un.", "The Agent failed to start. See the log."), ToolTipIcon.Error);
            }
        }

        private void OnAgentExited(object sender, EventArgs e)
        {
            Process p = sender as Process;
            try { ui.BeginInvoke(new MethodInvoker(delegate { HandleExit(p); })); } catch { }
        }

        private void HandleExit(Process p)
        {
            if (quitting || p != proc) return;

            int code = -1;
            try { code = p.ExitCode; } catch { }
            Log("agent exited (code " + code + ")");
            proc = null;

            DateTime now = DateTime.UtcNow;
            if ((now - windowStart).TotalSeconds > 60)
            {
                windowStart = now;
                restarts = 0;
            }
            restarts++;

            if (restarts > 5)
            {
                Balloon(S("Agent-i vazhdon të mbyllet. Mund të jetë porta 4455 e zënë. Shih log-un.",
                          "The Agent keeps stopping. Port 4455 may be in use. See the log."), ToolTipIcon.Error);
                return;
            }

            System.Windows.Forms.Timer t = new System.Windows.Forms.Timer();
            t.Interval = 2000;
            t.Tick += delegate { t.Stop(); t.Dispose(); StartAgent(); };
            t.Start();
        }

        private void StopAgent()
        {
            Process p = proc;
            proc = null;
            if (p == null) return;
            try
            {
                if (!p.HasExited)
                {
                    ProcessStartInfo k = new ProcessStartInfo("taskkill", "/PID " + p.Id + " /T /F");
                    k.CreateNoWindow = true;
                    k.UseShellExecute = false;
                    Process kp = Process.Start(k);
                    if (kp != null) kp.WaitForExit(3000);
                }
            }
            catch { }
            try { p.WaitForExit(2000); } catch { }
        }

        private void RestartAgent()
        {
            restarts = 0;
            windowStart = DateTime.UtcNow;
            StopAgent();
            StartAgent();
        }

        private void OpenWhenReady()
        {
            ThreadPool.QueueUserWorkItem(delegate
            {
                for (int i = 0; i < 30; i++)
                {
                    if (quitting) return;
                    bool ok = false;
                    try
                    {
                        HttpWebRequest req = (HttpWebRequest)WebRequest.Create(HealthUrl);
                        req.Timeout = 1000;
                        using (WebResponse r = req.GetResponse()) { ok = true; }
                    }
                    catch { }

                    if (ok)
                    {
                        try { ui.BeginInvoke(new MethodInvoker(delegate { OpenUrl(PairingUrl); })); } catch { }
                        return;
                    }
                    Thread.Sleep(500);
                }
            });
        }

        // ---------- Menuja ----------

        private void OpenFilesFolder()
        {
            try
            {
                string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "DeskConnect");
                Directory.CreateDirectory(dir);
                Process.Start("explorer.exe", "\"" + dir + "\"");
            }
            catch { }
        }

        private void OpenLog()
        {
            try
            {
                if (!File.Exists(logFile)) File.WriteAllText(logFile, "", Encoding.UTF8);
                Process.Start("notepad.exe", "\"" + logFile + "\"");
            }
            catch { }
        }

        private static bool IsAutostart()
        {
            try
            {
                using (RegistryKey k = Registry.CurrentUser.OpenSubKey(RunKey))
                {
                    return k != null && k.GetValue("DeskConnect") != null;
                }
            }
            catch { return false; }
        }

        private static void SetAutostart(bool on)
        {
            try
            {
                using (RegistryKey k = Registry.CurrentUser.CreateSubKey(RunKey))
                {
                    if (on) k.SetValue("DeskConnect", "\"" + Application.ExecutablePath + "\" --autostart");
                    else k.DeleteValue("DeskConnect", false);
                }
            }
            catch { }
        }

        // Rregull i Firewall-it vetëm për rrjetet "Private" (kërkon konfirmim UAC)
        private void FixFirewall()
        {
            string rule = "DeskConnect Agent";
            string args = "/c netsh advfirewall firewall delete rule name=\"" + rule + "\" >nul 2>&1 & " +
                          "netsh advfirewall firewall add rule name=\"" + rule + "\" dir=in action=allow program=\"" +
                          nodeExe + "\" profile=private enable=yes";
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo("cmd.exe", args);
                psi.Verb = "runas";
                psi.UseShellExecute = true;
                psi.WindowStyle = ProcessWindowStyle.Hidden;
                Process.Start(psi);
                Balloon(S("Pasi të konfirmosh, provo përsëri lidhjen nga telefoni.",
                          "After you confirm, try connecting from the phone again."), ToolTipIcon.Info);
            }
            catch (Win32Exception)
            {
                // përdoruesi e anuloi UAC
            }
        }

        private void Quit()
        {
            quitting = true;
            StopAgent();
            try { tray.Visible = false; tray.Dispose(); } catch { }
            ExitThread();
        }
    }
}