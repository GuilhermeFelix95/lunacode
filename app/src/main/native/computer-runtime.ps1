# Luna computer-use runtime: one JSON request per stdin line, one JSON reply per stdout line.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Drawing, System.Web.Extensions
$source = @'
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Automation;

public static class LunaRt
{
    delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr h, EnumProc p, IntPtr l);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int i);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern uint SendInput(uint n, INPUT[] inputs, int size);
    [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attr, out int v, int size);
    [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    [DllImport("advapi32.dll")] static extern bool OpenProcessToken(IntPtr p, uint access, out IntPtr token);
    [DllImport("advapi32.dll")] static extern bool GetTokenInformation(IntPtr t, int cls, out int info, int len, out int ret);

    [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Explicit)] struct IU { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
    [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public IU u; }

    static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    static readonly Dictionary<long, Dictionary<int, AutomationElement>> Last = new Dictionary<long, Dictionary<int, AutomationElement>>();
    static readonly HashSet<uint> Baseline = new HashSet<uint>();

    static readonly string[] PasswordManagers = { "1password", "keepass", "keepassxc", "bitwarden", "lastpass", "dashlane", "enpass", "nordpass", "roboform", "keeper" };
    static readonly string[] SystemTools = { "cmd", "powershell", "pwsh", "windowsterminal", "wt", "regedit", "mmc", "taskmgr", "conhost" };
    static readonly string[] Interactive = { "Button", "Edit", "CheckBox", "RadioButton", "ComboBox", "ListItem", "TabItem", "MenuItem", "Hyperlink", "Document", "TreeItem", "Slider", "Spinner", "SplitButton", "DataItem" };

    public static void Run()
    {
        try { SetProcessDPIAware(); } catch { }
        foreach (Dictionary<string, object> w in Windows()) Baseline.Add(Convert.ToUInt32(w["pid"]));
        StreamReader input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
        StreamWriter output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false));
        output.AutoFlush = true;
        string line;
        while ((line = input.ReadLine()) != null)
        {
            if (line.Trim().Length == 0) continue;
            Dictionary<string, object> reply = new Dictionary<string, object>();
            try
            {
                Dictionary<string, object> req = Json.Deserialize<Dictionary<string, object>>(line);
                reply["id"] = req.ContainsKey("id") ? req["id"] : null;
                try { reply["result"] = Handle(req); reply["ok"] = true; }
                catch (Exception e) { reply["ok"] = false; reply["error"] = e.Message; }
            }
            catch (Exception e) { reply["ok"] = false; reply["error"] = "Bad request: " + e.Message; }
            output.WriteLine(Json.Serialize(reply));
        }
    }

    static object Handle(Dictionary<string, object> a)
    {
        string cmd = Str(a, "cmd");
        string guard = a.ContainsKey("guard") ? Str(a, "guard") : "balanced";
        switch (cmd)
        {
            case "list_apps": return ListApps();
            case "list_windows": return Windows();
            case "open_app": return OpenApp(a, guard);
            case "close_window": return CloseWindow(a, guard);
            case "state": return State(a, guard);
            case "screenshot": return Screenshot(a, guard);
            case "click": return Click(a, guard);
            case "move": return Move(a, guard);
            case "type": return TypeText(a, guard);
            case "key": return Key(a, guard);
            case "scroll": return Scroll(a, guard);
            case "drag": return Drag(a, guard);
            default: throw new Exception("Unknown command " + cmd);
        }
    }

    // ---- helpers ----
    static string Str(Dictionary<string, object> a, string k)
    {
        object v; if (!a.TryGetValue(k, out v) || v == null) throw new Exception("Missing " + k);
        return Convert.ToString(v);
    }
    static bool Has(Dictionary<string, object> a, string k) { object v; return a.TryGetValue(k, out v) && v != null; }
    static int Int(Dictionary<string, object> a, string k, int d)
    {
        object v; if (!a.TryGetValue(k, out v) || v == null) return d;
        return (int)Math.Round(Convert.ToDouble(v));
    }
    static IntPtr Hwnd(Dictionary<string, object> a)
    {
        IntPtr h = new IntPtr(Convert.ToInt64(a["hwnd"]));
        if (!IsWindow(h)) throw new Exception("Window " + h + " no longer exists. Call computer_list_windows again for current hwnds.");
        return h;
    }

    // Store (UWP) apps live inside an ApplicationFrameHost window; the real app is a child window.
    static uint RealPid(IntPtr h)
    {
        uint pid; GetWindowThreadProcessId(h, out pid);
        if (ProcessName(pid).ToLowerInvariant() != "applicationframehost") return pid;
        uint real = pid;
        EnumChildWindows(h, delegate (IntPtr c, IntPtr l)
        {
            uint cp; GetWindowThreadProcessId(c, out cp);
            if (cp != pid) { real = cp; return false; }
            return true;
        }, IntPtr.Zero);
        return real;
    }

    static string ProcessName(uint pid)
    {
        try { return Process.GetProcessById((int)pid).ProcessName; } catch { return "unknown"; }
    }
    static string Title(IntPtr h)
    {
        int n = GetWindowTextLength(h);
        if (n <= 0) return "";
        StringBuilder sb = new StringBuilder(n + 1);
        GetWindowText(h, sb, sb.Capacity);
        return sb.ToString();
    }
    static bool Cloaked(IntPtr h)
    {
        int v; return DwmGetWindowAttribute(h, 13, out v, 4) == 0 && v != 0;
    }
    static bool TokenElevated(IntPtr token)
    {
        int e; int r;
        return GetTokenInformation(token, 20, out e, 4, out r) && e != 0;
    }
    static bool Elevated(uint pid)
    {
        IntPtr p = OpenProcess(0x1000, false, pid);
        if (p == IntPtr.Zero) return true;
        try
        {
            IntPtr token;
            if (!OpenProcessToken(p, 0x8, out token)) return true;
            try { return TokenElevated(token); }
            finally { CloseHandle(token); }
        }
        finally { CloseHandle(p); }
    }
    static bool SelfElevated()
    {
        IntPtr token;
        if (!OpenProcessToken(Process.GetCurrentProcess().Handle, 0x8, out token)) return false;
        try { return TokenElevated(token); }
        finally { CloseHandle(token); }
    }

    static void Guard(IntPtr h, string guard)
    {
        if (guard == "open") return;
        uint pid = RealPid(h);
        string name = ProcessName(pid).ToLowerInvariant();
        foreach (string m in PasswordManagers)
            if (name.Contains(m)) throw new Exception("Blocked: " + name + " is a password manager.");
        if (!SelfElevated() && Elevated(pid)) throw new Exception("Blocked: " + name + " runs as administrator and cannot be controlled.");
        if (guard == "strict")
        {
            if (Array.IndexOf(SystemTools, name) >= 0) throw new Exception("Blocked in restricted mode: " + name + " is a system tool.");
            if (!Baseline.Contains(pid)) throw new Exception("Blocked in restricted mode: " + name + " was opened after Luna started.");
        }
    }

    static IntPtr Target(Dictionary<string, object> a)
    {
        if (Has(a, "hwnd")) return Hwnd(a);
        return GetForegroundWindow();
    }

    static void Focus(IntPtr h)
    {
        if (h == IntPtr.Zero) return;
        if (!IsIconic(h) && GetForegroundWindow() == h) return;
        if (IsIconic(h)) ShowWindow(h, 9);
        keybd_event(0x12, 0, 0, UIntPtr.Zero);
        keybd_event(0x12, 0, 2, UIntPtr.Zero);
        SetForegroundWindow(h);
        for (int i = 0; i < 20 && GetForegroundWindow() != h; i++) Thread.Sleep(50);
        Thread.Sleep(250);
    }

    // ---- listing ----
    static List<Dictionary<string, object>> Windows()
    {
        List<Dictionary<string, object>> list = new List<Dictionary<string, object>>();
        IntPtr fg = GetForegroundWindow();
        EnumWindows(delegate (IntPtr h, IntPtr l)
        {
            if (!IsWindowVisible(h) || Cloaked(h)) return true;
            string title = Title(h);
            if (title.Length == 0) return true;
            if ((GetWindowLong(h, -20) & 0x80) != 0) return true;
            RECT r; GetWindowRect(h, out r);
            // Tiny owned popups (tooltips, menus) are noise, not windows to work with.
            if (GetWindow(h, 4) != IntPtr.Zero && (r.R - r.L < 100 || r.B - r.T < 100)) return true;
            uint pid = RealPid(h);
            Dictionary<string, object> w = new Dictionary<string, object>();
            w["hwnd"] = h.ToInt64();
            w["pid"] = pid;
            w["app"] = ProcessName(pid);
            w["title"] = title;
            w["x"] = r.L; w["y"] = r.T; w["width"] = r.R - r.L; w["height"] = r.B - r.T;
            w["minimized"] = IsIconic(h);
            w["focused"] = h == fg;
            list.Add(w);
            return true;
        }, IntPtr.Zero);
        return list;
    }

    static object ListApps()
    {
        Dictionary<uint, Dictionary<string, object>> apps = new Dictionary<uint, Dictionary<string, object>>();
        foreach (Dictionary<string, object> w in Windows())
        {
            uint pid = Convert.ToUInt32(w["pid"]);
            if (!apps.ContainsKey(pid))
            {
                Dictionary<string, object> app = new Dictionary<string, object>();
                app["pid"] = pid; app["app"] = w["app"]; app["windows"] = 0;
                apps[pid] = app;
            }
            apps[pid]["windows"] = (int)apps[pid]["windows"] + 1;
        }
        return new List<Dictionary<string, object>>(apps.Values);
    }

    // ---- state and screenshots ----
    static string Png(Bitmap bmp)
    {
        using (MemoryStream ms = new MemoryStream())
        {
            bmp.Save(ms, ImageFormat.Png);
            return Convert.ToBase64String(ms.ToArray());
        }
    }

    static Bitmap CaptureWindow(IntPtr h, out RECT r)
    {
        GetWindowRect(h, out r);
        int w = Math.Max(1, r.R - r.L), ht = Math.Max(1, r.B - r.T);
        Bitmap bmp = new Bitmap(w, ht);
        bool ok;
        using (Graphics g = Graphics.FromImage(bmp))
        {
            IntPtr dc = g.GetHdc();
            try { ok = PrintWindow(h, dc, 2); } finally { g.ReleaseHdc(dc); }
        }
        if (!ok || IsBlank(bmp))
        {
            using (Graphics g = Graphics.FromImage(bmp)) g.CopyFromScreen(r.L, r.T, 0, 0, new Size(w, ht));
        }
        return bmp;
    }

    static bool IsBlank(Bitmap bmp)
    {
        for (int i = 0; i < 9; i++)
        {
            Color c = bmp.GetPixel((bmp.Width - 1) * (i % 3) / 2, (bmp.Height - 1) * (i / 3) / 2);
            if (c.R != 0 || c.G != 0 || c.B != 0) return false;
        }
        return true;
    }

    static object Screenshot(Dictionary<string, object> a, string guard)
    {
        Dictionary<string, object> res = new Dictionary<string, object>();
        if (Has(a, "hwnd"))
        {
            IntPtr h = Hwnd(a);
            Guard(h, guard);
            RECT r;
            using (Bitmap bmp = CaptureWindow(h, out r))
            {
                res["image"] = Png(bmp); res["x"] = r.L; res["y"] = r.T; res["width"] = bmp.Width; res["height"] = bmp.Height;
            }
            return res;
        }
        int vx = GetSystemMetrics(76), vy = GetSystemMetrics(77), vw = GetSystemMetrics(78), vh = GetSystemMetrics(79);
        using (Bitmap bmp = new Bitmap(vw, vh))
        {
            using (Graphics g = Graphics.FromImage(bmp)) g.CopyFromScreen(vx, vy, 0, 0, new Size(vw, vh));
            res["image"] = Png(bmp); res["x"] = vx; res["y"] = vy; res["width"] = vw; res["height"] = vh;
        }
        return res;
    }

    static bool IsInteractive(string type)
    {
        return Array.IndexOf(Interactive, type) >= 0;
    }

    static void Walk(AutomationElement el, int depth, StringBuilder sb, Dictionary<int, AutomationElement> map, ref int count)
    {
        if (depth > 14 || count > 600) return;
        AutomationElement child = TreeWalker.ControlViewWalker.GetFirstChild(el);
        while (child != null && count <= 600)
        {
            AutomationElement.AutomationElementInformation c;
            try { c = child.Current; } catch { child = TreeWalker.ControlViewWalker.GetNextSibling(child); continue; }
            if (!c.IsOffscreen)
            {
                string type = c.ControlType.ProgrammaticName.Replace("ControlType.", "");
                string name = c.Name == null ? "" : c.Name.Replace("\n", " ");
                if (name.Length > 100) name = name.Substring(0, 100) + "...";
                bool interactive = IsInteractive(type);
                string value = "";
                if (c.IsPassword) value = " [password field, value hidden]";
                else
                {
                    object vp;
                    if (child.TryGetCurrentPattern(ValuePattern.Pattern, out vp))
                    {
                        string v = ((ValuePattern)vp).Current.Value;
                        if (!string.IsNullOrEmpty(v)) value = " value=\"" + (v.Length > 80 ? v.Substring(0, 80) + "..." : v).Replace("\n", " ") + "\"";
                    }
                }
                if (interactive || name.Length > 0)
                {
                    count++;
                    string idx = "";
                    if (interactive)
                    {
                        int n = map.Count + 1;
                        map[n] = child;
                        idx = "[" + n + "] ";
                    }
                    sb.Append(new string(' ', Math.Min(depth, 10) * 2)).Append(idx).Append(type);
                    if (name.Length > 0) sb.Append(" \"").Append(name).Append("\"");
                    sb.Append(value);
                    if (!c.IsEnabled) sb.Append(" (disabled)");
                    sb.Append("\n");
                }
                Walk(child, depth + 1, sb, map, ref count);
            }
            child = TreeWalker.ControlViewWalker.GetNextSibling(child);
        }
    }

    static object CloseWindow(Dictionary<string, object> a, string guard)
    {
        IntPtr h = Hwnd(a);
        Guard(h, guard);
        PostMessage(h, 0x0010, IntPtr.Zero, IntPtr.Zero);
        for (int i = 0; i < 20 && IsWindow(h); i++) Thread.Sleep(100);
        return new Dictionary<string, object> { { "closed", !IsWindow(h) } };
    }

    static object State(Dictionary<string, object> a, string guard)
    {
        IntPtr h = Hwnd(a);
        Guard(h, guard);
        Focus(h);
        Dictionary<int, AutomationElement> map = new Dictionary<int, AutomationElement>();
        StringBuilder sb = new StringBuilder();
        int count = 0;
        Walk(AutomationElement.FromHandle(h), 0, sb, map, ref count);
        Last[h.ToInt64()] = map;
        Dictionary<string, object> res = (Dictionary<string, object>)Screenshot(a, guard);
        res["tree"] = sb.ToString();
        res["elements"] = map.Count;
        return res;
    }

    // ---- input ----
    static void Send(params INPUT[] inputs) { SendInput((uint)inputs.Length, inputs, Marshal.SizeOf(typeof(INPUT))); }

    static INPUT MouseEv(uint flags, uint data)
    {
        INPUT i = new INPUT(); i.type = 0; i.u.mi.dwFlags = flags; i.u.mi.mouseData = data; return i;
    }
    static INPUT KeyEv(ushort vk, ushort scan, uint flags)
    {
        INPUT i = new INPUT(); i.type = 1; i.u.ki.vk = vk; i.u.ki.scan = scan; i.u.ki.flags = flags; return i;
    }

    static void ButtonFlags(string button, out uint down, out uint up)
    {
        if (button == "right") { down = 0x8; up = 0x10; }
        else if (button == "middle") { down = 0x20; up = 0x40; }
        else { down = 0x2; up = 0x4; }
    }

    static void ResolvePoint(Dictionary<string, object> a, out int x, out int y, out IntPtr h)
    {
        if (Has(a, "index"))
        {
            h = Hwnd(a);
            Dictionary<int, AutomationElement> map;
            if (!Last.TryGetValue(h.ToInt64(), out map)) throw new Exception("Read the window state first.");
            AutomationElement el;
            if (!map.TryGetValue(Int(a, "index", 0), out el)) throw new Exception("No element with that index; read the state again.");
            System.Windows.Rect r = el.Current.BoundingRectangle;
            if (r.IsEmpty || r.Width <= 0) throw new Exception("That element is not visible; read the state again.");
            x = (int)(r.X + r.Width / 2); y = (int)(r.Y + r.Height / 2);
            return;
        }
        x = Int(a, "x", int.MinValue); y = Int(a, "y", int.MinValue);
        if (x == int.MinValue || y == int.MinValue) throw new Exception("Give an index or x and y.");
        h = IntPtr.Zero;
        if (Has(a, "hwnd")) { h = Hwnd(a); RECT r; GetWindowRect(h, out r); x += r.L; y += r.T; }
    }

    static IntPtr GuardPoint(int x, int y, IntPtr h, string guard)
    {
        if (h == IntPtr.Zero)
        {
            POINT p; p.X = x; p.Y = y;
            IntPtr w = WindowFromPoint(p);
            h = w == IntPtr.Zero ? IntPtr.Zero : GetAncestor(w, 2);
        }
        if (h != IntPtr.Zero) Guard(h, guard);
        return h;
    }

    static object Click(Dictionary<string, object> a, string guard)
    {
        int x, y; IntPtr h;
        ResolvePoint(a, out x, out y, out h);
        h = GuardPoint(x, y, h, guard);
        Focus(h);
        uint down, up; ButtonFlags(Has(a, "button") ? Str(a, "button") : "left", out down, out up);
        int count = Math.Max(1, Math.Min(3, Int(a, "count", 1)));
        Glide(x, y);
        Thread.Sleep(40);
        for (int i = 0; i < count; i++) { Send(MouseEv(down, 0)); Send(MouseEv(up, 0)); Thread.Sleep(30); }
        return At(x, y);
    }

    static object Move(Dictionary<string, object> a, string guard)
    {
        int x, y; IntPtr h;
        ResolvePoint(a, out x, out y, out h);
        h = GuardPoint(x, y, h, guard);
        Focus(h);
        Glide(x, y);
        return At(x, y);
    }

    // Moves the cursor in small steps so the movement can be followed, instead of jumping.
    static void Glide(int x, int y)
    {
        POINT from;
        if (!GetCursorPos(out from)) { SetCursorPos(x, y); return; }
        for (int i = 1; i <= 10; i++)
        {
            SetCursorPos(from.X + (x - from.X) * i / 10, from.Y + (y - from.Y) * i / 10);
            Thread.Sleep(12);
        }
    }

    static object Drag(Dictionary<string, object> a, string guard)
    {
        int x1, y1, x2, y2; IntPtr h1, h2;
        Dictionary<string, object> from = new Dictionary<string, object>(), to = new Dictionary<string, object>();
        if (Has(a, "hwnd")) { from["hwnd"] = a["hwnd"]; to["hwnd"] = a["hwnd"]; }
        from["x"] = a["x"]; from["y"] = a["y"]; to["x"] = a["toX"]; to["y"] = a["toY"];
        ResolvePoint(from, out x1, out y1, out h1);
        ResolvePoint(to, out x2, out y2, out h2);
        h1 = GuardPoint(x1, y1, h1, guard);
        GuardPoint(x2, y2, h2, guard);
        Focus(h1);
        SetCursorPos(x1, y1); Thread.Sleep(60);
        Send(MouseEv(0x2, 0));
        for (int i = 1; i <= 12; i++) { SetCursorPos(x1 + (x2 - x1) * i / 12, y1 + (y2 - y1) * i / 12); Thread.Sleep(15); }
        Thread.Sleep(60);
        Send(MouseEv(0x4, 0));
        Dictionary<string, object> end = (Dictionary<string, object>)At(x2, y2);
        end["fromX"] = x1; end["fromY"] = y1;
        return end;
    }

    static object Scroll(Dictionary<string, object> a, string guard)
    {
        int x, y; IntPtr h;
        ResolvePoint(a, out x, out y, out h);
        GuardPoint(x, y, h, guard);
        SetCursorPos(x, y); Thread.Sleep(40);
        int dy = Int(a, "dy", 0), dx = Int(a, "dx", 0);
        if (dy != 0) Send(MouseEv(0x800, unchecked((uint)(dy * -120))));
        if (dx != 0) Send(MouseEv(0x1000, unchecked((uint)(dx * 120))));
        return At(x, y);
    }

    static object TypeText(Dictionary<string, object> a, string guard)
    {
        IntPtr target = Target(a);
        if (target != IntPtr.Zero) Guard(target, guard);
        if (Has(a, "index")) Click(a, guard);
        else if (target != IntPtr.Zero && Has(a, "hwnd")) Focus(target);
        string text = Str(a, "text");
        foreach (char ch in text)
        {
            if (ch == '\r') continue;
            if (ch == '\n') { PressVk(0x0D, false); continue; }
            Send(KeyEv(0, ch, 0x4), KeyEv(0, ch, 0x4 | 0x2));
            Thread.Sleep(4);
        }
        return Ok();
    }

    static void PressVk(ushort vk, bool extended)
    {
        uint ext = extended ? 0x1u : 0u;
        Send(KeyEv(vk, 0, ext), KeyEv(vk, 0, ext | 0x2));
    }

    static Dictionary<string, ushort> Names = new Dictionary<string, ushort> {
        {"enter",0x0D},{"return",0x0D},{"tab",0x09},{"esc",0x1B},{"escape",0x1B},{"space",0x20},{"backspace",0x08},
        {"delete",0x2E},{"del",0x2E},{"insert",0x2D},{"home",0x24},{"end",0x23},{"pageup",0x21},{"pagedown",0x22},
        {"left",0x25},{"up",0x26},{"right",0x27},{"down",0x28},{"ctrl",0x11},{"control",0x11},{"shift",0x10},
        {"alt",0x12},{"win",0x5B},{"windows",0x5B},{"meta",0x5B},{"cmd",0x5B}
    };
    static bool IsExtended(ushort vk)
    {
        return (vk >= 0x21 && vk <= 0x28) || vk == 0x2D || vk == 0x2E || vk == 0x5B;
    }
    static ushort VkOf(string name)
    {
        string n = name.Trim().ToLowerInvariant();
        ushort vk;
        if (Names.TryGetValue(n, out vk)) return vk;
        if (n.Length == 1)
        {
            char c = char.ToUpperInvariant(n[0]);
            if ((c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9')) return c;
        }
        if (n.Length >= 2 && n[0] == 'f')
        {
            int f; if (int.TryParse(n.Substring(1), out f) && f >= 1 && f <= 12) return (ushort)(0x70 + f - 1);
        }
        throw new Exception("Unknown key " + name);
    }

    static object Key(Dictionary<string, object> a, string guard)
    {
        IntPtr target = Target(a);
        if (target != IntPtr.Zero) Guard(target, guard);
        if (target != IntPtr.Zero && Has(a, "hwnd")) Focus(target);
        string[] parts = Str(a, "keys").Split('+');
        List<ushort> codes = new List<ushort>();
        foreach (string p in parts) codes.Add(VkOf(p));
        if (guard == "strict")
        {
            if (codes.Contains(0x5B)) throw new Exception("Blocked in restricted mode: shortcuts with the Windows key.");
            if (codes.Contains(0x12) && codes.Contains(0x73)) throw new Exception("Blocked in restricted mode: Alt+F4.");
        }
        foreach (ushort c in codes) Send(KeyEv(c, 0, IsExtended(c) ? 0x1u : 0u));
        for (int i = codes.Count - 1; i >= 0; i--) Send(KeyEv(codes[i], 0, (IsExtended(codes[i]) ? 0x1u : 0u) | 0x2));
        return Ok();
    }

    static object OpenApp(Dictionary<string, object> a, string guard)
    {
        string name = Str(a, "name").Trim();
        string lower = name.ToLowerInvariant();
        if (guard == "strict") throw new Exception("Blocked in restricted mode: only apps already open when Luna started can be used.");
        foreach (string m in PasswordManagers)
            if (lower.Contains(m)) throw new Exception("Blocked: " + name + " is a password manager.");
        ProcessStartInfo list = new ProcessStartInfo("powershell.exe",
            "-NoProfile -NonInteractive -Command \"[Console]::OutputEncoding=[Text.Encoding]::UTF8; ConvertTo-Json -InputObject @(Get-StartApps | Select-Object Name,AppID) -Compress\"");
        list.RedirectStandardOutput = true; list.UseShellExecute = false; list.CreateNoWindow = true;
        list.StandardOutputEncoding = Encoding.UTF8;
        string json;
        using (Process p = Process.Start(list)) { json = p.StandardOutput.ReadToEnd(); p.WaitForExit(); }
        string appId = null, found = null; int best = 0;
        foreach (object o in (IEnumerable)Json.DeserializeObject(json))
        {
            Dictionary<string, object> e = (Dictionary<string, object>)o;
            string n = Convert.ToString(e["Name"]); string ln = n.ToLowerInvariant();
            int score = ln == lower ? 3 : ln.StartsWith(lower) ? 2 : ln.Contains(lower) ? 1 : 0;
            if (score > best) { best = score; appId = Convert.ToString(e["AppID"]); found = n; }
        }
        if (appId == null) throw new Exception("No installed app matches \"" + name + "\".");
        foreach (string m in PasswordManagers)
            if (found.ToLowerInvariant().Contains(m)) throw new Exception("Blocked: " + found + " is a password manager.");
        HashSet<long> before = new HashSet<long>();
        foreach (Dictionary<string, object> w in Windows()) before.Add((long)w["hwnd"]);
        Process.Start(new ProcessStartInfo("explorer.exe", "\"shell:AppsFolder\\" + appId + "\"") { UseShellExecute = false });
        for (int i = 0; i < 40; i++)
        {
            Thread.Sleep(250);
            foreach (Dictionary<string, object> w in Windows())
            {
                if (before.Contains((long)w["hwnd"])) continue;
                Thread.Sleep(700);
                foreach (Dictionary<string, object> n2 in Windows())
                    if ((long)n2["hwnd"] == (long)w["hwnd"]) { n2["opened"] = found; return n2; }
                w["opened"] = found;
                return w;
            }
        }
        throw new Exception("Started " + found + " but no new window appeared yet. Call computer_list_windows in a moment.");
    }

    static object At(int x, int y) { Dictionary<string, object> r = new Dictionary<string, object>(); r["done"] = true; r["x"] = x; r["y"] = y; return r; }
    static object Ok() { Dictionary<string, object> r = new Dictionary<string, object>(); r["done"] = true; return r; }
}
'@
Add-Type -ReferencedAssemblies System.Drawing, System.Web.Extensions, UIAutomationClient, UIAutomationTypes, WindowsBase -TypeDefinition $source -Language CSharp
[LunaRt]::Run()
