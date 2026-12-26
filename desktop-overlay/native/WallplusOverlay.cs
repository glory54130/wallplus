using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Effects;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using System.Windows.Threading;
using WinForms = System.Windows.Forms;
using Drawing = System.Drawing;
using DrawingImaging = System.Drawing.Imaging;

namespace WallplusOverlay
{
    // =========================================================================
    // Data Models
    // =========================================================================

    public class DanmakuItem
    {
        public string id { get; set; }
        public string author { get; set; }
        public string text { get; set; }
        public string color { get; set; }
        public bool pinned { get; set; }
        public bool answered { get; set; }
        public long createdAt { get; set; }
    }

    public class BankItemDto
    {
        public string id { get; set; }
        public string type { get; set; }
        public string title { get; set; }
        public string prompt { get; set; }
        public string screenshotUrl { get; set; }
        public bool allowMultiple { get; set; }
        public bool hasCorrectOrder { get; set; }
        public int optionCount { get; set; }
        public int zoneCount { get; set; }
        public int launchedCount { get; set; }
        public double order { get; set; }
    }

    public class ActiveActivityDto
    {
        public string id { get; set; }
        public string type { get; set; }
        public string title { get; set; }
        public string status { get; set; }
        public int responseCount { get; set; }
    }

    public class BuzzerDto
    {
        public string id { get; set; }
        public string status { get; set; }
        public string prompt { get; set; }
        public long startedAt { get; set; }
        public string winnerUid { get; set; }
        public string winnerName { get; set; }
        public double elapsedMs { get; set; }
    }

    public class DrawDto
    {
        public string winnerUid { get; set; }
        public string winnerName { get; set; }
        public long drawnAt { get; set; }
        public int round { get; set; }
    }

    public class StudioStateDto
    {
        public string wallId { get; set; }
        public string title { get; set; }
        public string joinUrl { get; set; }
        public bool authenticated { get; set; }
        public BuzzerDto buzzer { get; set; }
        public DrawDto activeDraw { get; set; }
        public ActiveActivityDto activeActivity { get; set; }
        public int participantCount { get; set; }
        public List<BankItemDto> questionBank { get; set; }
        public List<DanmakuItem> danmaku { get; set; }
        public string error { get; set; }
    }

    public class SavedSession
    {
        public string origin { get; set; }
        public string wallId { get; set; }
        public string apiKey { get; set; }
        public string refreshToken { get; set; }
        public string encryptedRefreshToken { get; set; }
    }

    // =========================================================================
    // Macaron Pastel Design System (Rounded Pills, Soft Fonts, Warm Cream Base)
    // =========================================================================

    internal static class MacaronUI
    {
        public static readonly FontFamily MainFont = new FontFamily("Microsoft JhengHei UI, Yu Gothic UI, Segoe UI");

        // Palette
        public static readonly Color CreamBg = Color.FromRgb(255, 252, 248);       // #FFFCF8
        public static readonly Color SoftCard = Color.FromRgb(255, 255, 255);      // #FFFFFF
        public static readonly Color InkDark = Color.FromRgb(55, 48, 84);          // #373054 (warm plum-slate)
        public static readonly Color InkMuted = Color.FromRgb(120, 113, 148);      // #787194

        public static readonly Color LavenderBg = Color.FromRgb(237, 233, 254);    // #EDE9FE
        public static readonly Color LavenderBorder = Color.FromRgb(196, 181, 253);// #C4B5FD
        public static readonly Color LavenderAccent = Color.FromRgb(139, 92, 246); // #8B5CF6

        public static readonly Color RoseBg = Color.FromRgb(255, 241, 242);        // #FFF1F2
        public static readonly Color RoseBorder = Color.FromRgb(253, 164, 175);    // #FDA4AF
        public static readonly Color RoseAccent = Color.FromRgb(244, 114, 182);    // #F472B6
        public static readonly Color CoralAccent = Color.FromRgb(251, 113, 133);   // #FB7185

        public static readonly Color MintBg = Color.FromRgb(209, 250, 229);        // #D1FAE5
        public static readonly Color MintBorder = Color.FromRgb(110, 231, 183);    // #6EE7B7
        public static readonly Color MintAccent = Color.FromRgb(52, 211, 153);     // #34D399
        public static readonly Color MintInk = Color.FromRgb(6, 95, 70);           // #065F46

        public static readonly Color ButterBg = Color.FromRgb(254, 243, 199);      // #FEF3C7
        public static readonly Color ButterBorder = Color.FromRgb(252, 211, 77);   // #FCD34D
        public static readonly Color ButterAccent = Color.FromRgb(245, 158, 11);   // #F59E0B
        public static readonly Color ButterInk = Color.FromRgb(146, 64, 14);       // #92400E

        public static readonly Color SkyBg = Color.FromRgb(224, 242, 254);         // #E0F2FE
        public static readonly Color SkyBorder = Color.FromRgb(125, 211, 252);     // #7DD3FC
        public static readonly Color SkyAccent = Color.FromRgb(56, 189, 248);      // #38BDF8

        public static LinearGradientBrush MakeHeaderGradient()
        {
            var g = new LinearGradientBrush { StartPoint = new Point(0, 0), EndPoint = new Point(1, 0.4) };
            g.GradientStops.Add(new GradientStop(Color.FromRgb(243, 232, 255), 0.0)); // soft lavender
            g.GradientStops.Add(new GradientStop(Color.FromRgb(252, 231, 243), 0.55)); // sakura pink
            g.GradientStops.Add(new GradientStop(Color.FromRgb(236, 253, 245), 1.0)); // mint cream
            return g;
        }

        public static LinearGradientBrush MakeBallGradient()
        {
            var g = new LinearGradientBrush { StartPoint = new Point(0, 0), EndPoint = new Point(1, 1) };
            g.GradientStops.Add(new GradientStop(Color.FromRgb(244, 114, 182), 0.0)); // strawberry pink
            g.GradientStops.Add(new GradientStop(Color.FromRgb(167, 139, 250), 0.52)); // macaron lavender
            g.GradientStops.Add(new GradientStop(Color.FromRgb(56, 189, 248), 1.0)); // sky blue
            return g;
        }

        public static ControlTemplate CreateRoundedButtonTemplate(double radius)
        {
            var template = new ControlTemplate(typeof(Button));
            var borderFactory = new FrameworkElementFactory(typeof(Border));
            borderFactory.Name = "btnBorder";
            borderFactory.SetValue(Border.CornerRadiusProperty, new CornerRadius(radius));
            borderFactory.SetBinding(Border.BackgroundProperty, new System.Windows.Data.Binding("Background") { RelativeSource = System.Windows.Data.RelativeSource.TemplatedParent });
            borderFactory.SetBinding(Border.BorderBrushProperty, new System.Windows.Data.Binding("BorderBrush") { RelativeSource = System.Windows.Data.RelativeSource.TemplatedParent });
            borderFactory.SetBinding(Border.BorderThicknessProperty, new System.Windows.Data.Binding("BorderThickness") { RelativeSource = System.Windows.Data.RelativeSource.TemplatedParent });
            borderFactory.SetBinding(Border.PaddingProperty, new System.Windows.Data.Binding("Padding") { RelativeSource = System.Windows.Data.RelativeSource.TemplatedParent });

            var cp = new FrameworkElementFactory(typeof(ContentPresenter));
            cp.SetValue(ContentPresenter.HorizontalAlignmentProperty, HorizontalAlignment.Center);
            cp.SetValue(ContentPresenter.VerticalAlignmentProperty, VerticalAlignment.Center);
            borderFactory.AppendChild(cp);
            template.VisualTree = borderFactory;

            var hoverTrigger = new Trigger { Property = UIElement.IsMouseOverProperty, Value = true };
            hoverTrigger.Setters.Add(new Setter(UIElement.OpacityProperty, 0.88));
            template.Triggers.Add(hoverTrigger);

            var pressTrigger = new Trigger { Property = Button.IsPressedProperty, Value = true };
            pressTrigger.Setters.Add(new Setter(UIElement.OpacityProperty, 0.74));
            template.Triggers.Add(pressTrigger);

            var disabledTrigger = new Trigger { Property = UIElement.IsEnabledProperty, Value = false };
            disabledTrigger.Setters.Add(new Setter(UIElement.OpacityProperty, 0.42));
            template.Triggers.Add(disabledTrigger);

            return template;
        }

        public static Button MakePillButton(string text, Color bg, Color fg, double radius, Thickness padding, double fontSize)
        {
            return new Button
            {
                Content = text,
                Background = new SolidColorBrush(bg),
                Foreground = new SolidColorBrush(fg),
                BorderBrush = Brushes.Transparent,
                BorderThickness = new Thickness(0),
                Padding = padding,
                FontSize = fontSize,
                FontWeight = FontWeights.Bold,
                Cursor = Cursors.Hand,
                FontFamily = MainFont,
                Template = CreateRoundedButtonTemplate(radius)
            };
        }

        public static Border MakeRoundedInput(out TextBox box, string initialText)
        {
            box = new TextBox
            {
                Text = initialText ?? "",
                Background = Brushes.Transparent,
                Foreground = new SolidColorBrush(InkDark),
                CaretBrush = new SolidColorBrush(LavenderAccent),
                BorderThickness = new Thickness(0),
                Padding = new Thickness(8, 6, 8, 6),
                FontSize = 12.5,
                FontFamily = MainFont,
                VerticalContentAlignment = VerticalAlignment.Center
            };
            return new Border
            {
                Background = Brushes.White,
                BorderBrush = new SolidColorBrush(LavenderBorder),
                BorderThickness = new Thickness(1.3),
                CornerRadius = new CornerRadius(10),
                Margin = new Thickness(0, 0, 0, 8),
                Child = box
            };
        }

        public static Style CreateMacaronTabItemStyle()
        {
            var style = new Style(typeof(TabItem));
            style.Setters.Add(new Setter(Control.FontFamilyProperty, MainFont));
            style.Setters.Add(new Setter(Control.FontSizeProperty, 12.0));
            style.Setters.Add(new Setter(Control.FontWeightProperty, FontWeights.Bold));
            style.Setters.Add(new Setter(Control.ForegroundProperty, new SolidColorBrush(InkMuted)));
            style.Setters.Add(new Setter(FrameworkElement.CursorProperty, Cursors.Hand));

            var template = new ControlTemplate(typeof(TabItem));
            var borderFactory = new FrameworkElementFactory(typeof(Border));
            borderFactory.Name = "tabBorder";
            borderFactory.SetValue(Border.CornerRadiusProperty, new CornerRadius(12));
            borderFactory.SetValue(Border.PaddingProperty, new Thickness(10, 6, 10, 6));
            borderFactory.SetValue(Border.MarginProperty, new Thickness(2, 0, 4, 6));
            borderFactory.SetValue(Border.BackgroundProperty, new SolidColorBrush(Color.FromRgb(245, 243, 255)));

            var cp = new FrameworkElementFactory(typeof(ContentPresenter));
            cp.SetValue(ContentPresenter.ContentSourceProperty, "Header");
            cp.SetValue(ContentPresenter.HorizontalAlignmentProperty, HorizontalAlignment.Center);
            cp.SetValue(ContentPresenter.VerticalAlignmentProperty, VerticalAlignment.Center);
            borderFactory.AppendChild(cp);
            template.VisualTree = borderFactory;

            var selTrigger = new Trigger { Property = TabItem.IsSelectedProperty, Value = true };
            selTrigger.Setters.Add(new Setter(Border.BackgroundProperty, new SolidColorBrush(LavenderAccent), "tabBorder"));
            selTrigger.Setters.Add(new Setter(Control.ForegroundProperty, Brushes.White));
            template.Triggers.Add(selTrigger);

            style.Setters.Add(new Setter(Control.TemplateProperty, template));
            return style;
        }
    }

    // =========================================================================
    // Win32 Interop (Click-Through Topmost & Non-Activating Topmost)
    // =========================================================================

    internal static class NativeWin32
    {
        public const int GWL_EXSTYLE = -20;
        public const int WS_EX_TRANSPARENT = 0x00000020;
        public const int WS_EX_TOOLWINDOW = 0x00000080;
        public const int WS_EX_LAYERED = 0x00080000;
        public const int WS_EX_NOACTIVATE = 0x08000000;

        public static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
        public const uint SWP_NOSIZE = 0x0001;
        public const uint SWP_NOMOVE = 0x0002;
        public const uint SWP_NOACTIVATE = 0x0010;

        [DllImport("user32.dll")]
        public static extern int GetWindowLong(IntPtr hwnd, int index);

        [DllImport("user32.dll")]
        public static extern int SetWindowLong(IntPtr hwnd, int index, int newStyle);

        [DllImport("user32.dll", SetLastError = true)]
        public static extern bool SetWindowPos(
            IntPtr hWnd, IntPtr hWndInsertAfter,
            int X, int Y, int cx, int cy, uint uFlags);

        public static void MakeClickThroughTopmost(Window window)
        {
            var hwnd = new WindowInteropHelper(window).Handle;
            if (hwnd == IntPtr.Zero) return;
            int ex = GetWindowLong(hwnd, GWL_EXSTYLE);
            SetWindowLong(hwnd, GWL_EXSTYLE, ex | WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE);
            SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        }

        public static void MakeToolTopmost(Window window)
        {
            var hwnd = new WindowInteropHelper(window).Handle;
            if (hwnd == IntPtr.Zero) return;
            int ex = GetWindowLong(hwnd, GWL_EXSTYLE);
            SetWindowLong(hwnd, GWL_EXSTYLE, ex | WS_EX_TOOLWINDOW);
            SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        }

        public static void AssertTopmost(Window window)
        {
            if (window == null || !window.IsVisible) return;
            var hwnd = new WindowInteropHelper(window).Handle;
            if (hwnd == IntPtr.Zero) return;
            SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        }
    }

    // =========================================================================
    // Backend & Auth Client (Auto-refreshes Firebase ID Token)
    // =========================================================================

    public class WallplusApiClient
    {
        private readonly JavaScriptSerializer _json = new JavaScriptSerializer { MaxJsonLength = 16 * 1024 * 1024 };
        public string Origin { get; set; }
        public string WallId { get; set; }
        public string ApiKey { get; set; }
        public string RefreshToken { get; set; }

        private string _idToken;
        private DateTime _idTokenExpiry = DateTime.MinValue;

        public bool HasInstructorAuth
        {
            get { return !string.IsNullOrWhiteSpace(ApiKey) && !string.IsNullOrWhiteSpace(RefreshToken); }
        }

        public void ResetAuthCache()
        {
            _idToken = null;
            _idTokenExpiry = DateTime.MinValue;
        }

        public async Task<string> GetValidIdTokenAsync()
        {
            if (!HasInstructorAuth) return null;
            if (!string.IsNullOrEmpty(_idToken) && DateTime.UtcNow < _idTokenExpiry.AddMinutes(-3))
            {
                return _idToken;
            }
            try
            {
                string url = "https://securetoken.googleapis.com/v1/token?key=" + Uri.EscapeDataString(ApiKey);
                string form = "grant_type=refresh_token&refresh_token=" + Uri.EscapeDataString(RefreshToken);
                var req = (HttpWebRequest)WebRequest.Create(url);
                req.Method = "POST";
                req.ContentType = "application/x-www-form-urlencoded";
                req.Timeout = 15000;
                req.ReadWriteTimeout = 15000;
                byte[] formBytes = Encoding.UTF8.GetBytes(form);
                req.ContentLength = formBytes.Length;
                using (var s = await req.GetRequestStreamAsync())
                {
                    await s.WriteAsync(formBytes, 0, formBytes.Length);
                }
                using (var respObj = (HttpWebResponse)await req.GetResponseAsync())
                using (var sr = new StreamReader(respObj.GetResponseStream(), Encoding.UTF8))
                {
                    string resp = await sr.ReadToEndAsync();
                    var dict = _json.Deserialize<Dictionary<string, object>>(resp);
                    if (dict != null && dict.ContainsKey("id_token"))
                    {
                        _idToken = Convert.ToString(dict["id_token"]);
                        int expSec = 3600;
                        if (dict.ContainsKey("expires_in"))
                        {
                            int.TryParse(Convert.ToString(dict["expires_in"]), out expSec);
                        }
                        _idTokenExpiry = DateTime.UtcNow.AddSeconds(Math.Max(300, expSec));
                        return _idToken;
                    }
                }
            }
            catch
            {
                _idToken = null;
            }
            return null;
        }

        public async Task<StudioStateDto> FetchStudioStateAsync(bool includeBank)
        {
            if (!AppHelpers.IsAllowedOrigin(Origin) || !AppHelpers.IsValidWallId(WallId))
            {
                throw new InvalidOperationException("無效的伺服器網址或課堂代碼");
            }
            string url = Origin.TrimEnd('/') + "/api/overlay/studio?wallId=" + Uri.EscapeDataString(WallId) + "&includeBank=" + (includeBank ? "1" : "0");
            string token = await GetValidIdTokenAsync();
            var req = (HttpWebRequest)WebRequest.Create(url);
            req.Method = "GET";
            req.Headers["Cache-Control"] = "no-cache";
            req.Timeout = 15000;
            req.ReadWriteTimeout = 15000;
            if (!string.IsNullOrEmpty(token))
            {
                req.Headers[HttpRequestHeader.Authorization] = "Bearer " + token;
            }
            using (var resp = (HttpWebResponse)await req.GetResponseAsync())
            using (var sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
            {
                string raw = await sr.ReadToEndAsync();
                return _json.Deserialize<StudioStateDto>(raw);
            }
        }

        public async Task<Dictionary<string, object>> PostActionAsync(Dictionary<string, object> payload)
        {
            if (!AppHelpers.IsAllowedOrigin(Origin) || !AppHelpers.IsValidWallId(WallId))
            {
                throw new InvalidOperationException("無效的伺服器網址或課堂代碼");
            }
            string token = await GetValidIdTokenAsync();
            if (string.IsNullOrEmpty(token))
            {
                throw new InvalidOperationException("尚未配對講師授權，請先點上方「一鍵貼上連線碼授權」。");
            }
            payload["wallId"] = WallId;
            string url = Origin.TrimEnd('/') + "/api/overlay/studio";
            string body = _json.Serialize(payload);

            var req = (HttpWebRequest)WebRequest.Create(url);
            req.Method = "POST";
            req.ContentType = "application/json; charset=utf-8";
            req.Timeout = 15000;
            req.ReadWriteTimeout = 15000;
            req.Headers[HttpRequestHeader.Authorization] = "Bearer " + token;
            byte[] bytes = Encoding.UTF8.GetBytes(body);
            req.ContentLength = bytes.Length;
            using (var s = await req.GetRequestStreamAsync())
            {
                await s.WriteAsync(bytes, 0, bytes.Length);
            }

            try
            {
                using (var resp = (HttpWebResponse)await req.GetResponseAsync())
                using (var sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
                {
                    string text = await sr.ReadToEndAsync();
                    return _json.Deserialize<Dictionary<string, object>>(text);
                }
            }
            catch (WebException wex)
            {
                string errMsg = wex.Message;
                if (wex.Response != null)
                {
                    using (var sr = new StreamReader(wex.Response.GetResponseStream(), Encoding.UTF8))
                    {
                        string text = sr.ReadToEnd();
                        try
                        {
                            var d = _json.Deserialize<Dictionary<string, object>>(text);
                            if (d != null && d.ContainsKey("error")) errMsg = Convert.ToString(d["error"]);
                        }
                        catch { }
                    }
                }
                throw new Exception(errMsg);
            }
        }

        public async Task<string> UploadScreenshotAsync(byte[] jpgBytes)
        {
            if (!AppHelpers.IsAllowedOrigin(Origin) || !AppHelpers.IsValidWallId(WallId))
            {
                throw new InvalidOperationException("無效的伺服器網址或課堂代碼");
            }
            string token = await GetValidIdTokenAsync();
            if (string.IsNullOrEmpty(token))
            {
                throw new InvalidOperationException("尚未配對講師授權，無法上傳截圖。");
            }
            string url = Origin.TrimEnd('/') + "/api/upload/proxy";
            string boundary = "----WallplusBoundary" + DateTime.UtcNow.Ticks.ToString("x");
            string fileName = "ppt_" + DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() + ".jpg";

            using (var ms = new MemoryStream())
            {
                Action<string> writeText = (txt) =>
                {
                    byte[] b = Encoding.UTF8.GetBytes(txt);
                    ms.Write(b, 0, b.Length);
                };

                writeText("--" + boundary + "\r\n");
                writeText("Content-Disposition: form-data; name=\"wallId\"\r\n\r\n" + WallId + "\r\n");

                writeText("--" + boundary + "\r\n");
                writeText("Content-Disposition: form-data; name=\"fileName\"\r\n\r\n" + fileName + "\r\n");

                writeText("--" + boundary + "\r\n");
                writeText("Content-Disposition: form-data; name=\"file\"; filename=\"" + fileName + "\"\r\n");
                writeText("Content-Type: image/jpeg\r\n\r\n");
                ms.Write(jpgBytes, 0, jpgBytes.Length);
                writeText("\r\n--" + boundary + "--\r\n");

                byte[] bodyBytes = ms.ToArray();
                var req = (HttpWebRequest)WebRequest.Create(url);
                req.Method = "POST";
                req.Timeout = 30000;
                req.ReadWriteTimeout = 30000;
                req.Headers[HttpRequestHeader.Authorization] = "Bearer " + token;
                req.ContentType = "multipart/form-data; boundary=" + boundary;
                req.ContentLength = bodyBytes.Length;
                using (var s = await req.GetRequestStreamAsync())
                {
                    await s.WriteAsync(bodyBytes, 0, bodyBytes.Length);
                }

                using (var resp = (HttpWebResponse)await req.GetResponseAsync())
                using (var sr = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
                {
                    string text = await sr.ReadToEndAsync();
                    var dict = _json.Deserialize<Dictionary<string, object>>(text);
                    if (dict != null && dict.ContainsKey("url"))
                    {
                        return Convert.ToString(dict["url"]);
                    }
                    throw new Exception("截圖上傳未回傳網址");
                }
            }
        }
    }

    // =========================================================================
    // Helper: Session Persistence & Native Screen Capture
    // =========================================================================

    internal static class AppHelpers
    {
        private static readonly JavaScriptSerializer Json = new JavaScriptSerializer();

        public static string SessionPath
        {
            get
            {
                string dir = System.IO.Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "WallplusOverlay"
                );
                if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
                return System.IO.Path.Combine(dir, "session.json");
            }
        }

        public static bool IsAllowedOrigin(string origin)
        {
            if (string.IsNullOrWhiteSpace(origin)) return false;
            Uri uri;
            if (!Uri.TryCreate(origin.Trim(), UriKind.Absolute, out uri)) return false;
            if (uri.Scheme.Equals("https", StringComparison.OrdinalIgnoreCase))
            {
                return !string.IsNullOrWhiteSpace(uri.Host);
            }
            if (uri.Scheme.Equals("http", StringComparison.OrdinalIgnoreCase))
            {
                string host = uri.Host.ToLowerInvariant();
                return host == "localhost" || host == "127.0.0.1";
            }
            return false;
        }

        public static bool IsValidWallId(string wallId)
        {
            if (string.IsNullOrWhiteSpace(wallId)) return false;
            return Regex.IsMatch(wallId.Trim(), @"^[a-zA-Z0-9_-]{3,80}$");
        }

        public static string NormalizeWallCode(string raw)
        {
            string trimmed = (raw ?? "").Trim();
            if (Regex.IsMatch(trimmed, @"^wp[a-z0-9]{4}$", RegexOptions.IgnoreCase))
            {
                return trimmed.ToUpperInvariant();
            }
            return trimmed;
        }

        public static void ClearSession()
        {
            try
            {
                if (File.Exists(SessionPath)) File.Delete(SessionPath);
            }
            catch { }
        }

        public static SavedSession LoadSession()
        {
            try
            {
                if (File.Exists(SessionPath))
                {
                    string raw = File.ReadAllText(SessionPath, Encoding.UTF8);
                    var s = Json.Deserialize<SavedSession>(raw) ?? new SavedSession();
                    if (!string.IsNullOrWhiteSpace(s.encryptedRefreshToken))
                    {
                        try
                        {
                            byte[] enc = Convert.FromBase64String(s.encryptedRefreshToken);
                            byte[] dec = ProtectedData.Unprotect(enc, null, DataProtectionScope.CurrentUser);
                            s.refreshToken = Encoding.UTF8.GetString(dec);
                        }
                        catch
                        {
                            s.refreshToken = "";
                        }
                    }
                    else if (!string.IsNullOrWhiteSpace(s.refreshToken))
                    {
                        // Migrate legacy plaintext session.json to DPAPI encryption immediately
                        SaveSession(s);
                    }
                    return s;
                }
            }
            catch { }
            return new SavedSession();
        }

        public static void SaveSession(SavedSession s)
        {
            try
            {
                string encToken = "";
                if (!string.IsNullOrWhiteSpace(s.refreshToken))
                {
                    byte[] plain = Encoding.UTF8.GetBytes(s.refreshToken);
                    byte[] enc = ProtectedData.Protect(plain, null, DataProtectionScope.CurrentUser);
                    encToken = Convert.ToBase64String(enc);
                }
                var toStore = new SavedSession
                {
                    origin = s.origin,
                    wallId = s.wallId,
                    apiKey = s.apiKey,
                    refreshToken = null,
                    encryptedRefreshToken = encToken
                };
                File.WriteAllText(SessionPath, Json.Serialize(toStore), Encoding.UTF8);
            }
            catch { }
        }

        public static Drawing.Bitmap CapturePrimaryScreen()
        {
            var bounds = WinForms.Screen.PrimaryScreen.Bounds;
            var bmp = new Drawing.Bitmap(bounds.Width, bounds.Height, DrawingImaging.PixelFormat.Format32bppArgb);
            using (var g = Drawing.Graphics.FromImage(bmp))
            {
                g.CopyFromScreen(bounds.X, bounds.Y, 0, 0, bounds.Size, Drawing.CopyPixelOperation.SourceCopy);
            }
            return bmp;
        }

        public static byte[] BitmapToJpegBytes(Drawing.Bitmap bmp, int maxWidth)
        {
            Drawing.Bitmap target = bmp;
            bool disposeTarget = false;
            if (bmp.Width > maxWidth)
            {
                int newW = maxWidth;
                int newH = (int)Math.Round(bmp.Height * ((double)maxWidth / bmp.Width));
                target = new Drawing.Bitmap(newW, newH);
                disposeTarget = true;
                using (var g = Drawing.Graphics.FromImage(target))
                {
                    g.InterpolationMode = Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                    g.DrawImage(bmp, 0, 0, newW, newH);
                }
            }
            try
            {
                using (var ms = new MemoryStream())
                {
                    var codec = DrawingImaging.ImageCodecInfo.GetImageEncoders()
                        .FirstOrDefault(c => c.FormatID == DrawingImaging.ImageFormat.Jpeg.Guid);
                    if (codec != null)
                    {
                        var encParams = new DrawingImaging.EncoderParameters(1);
                        encParams.Param[0] = new DrawingImaging.EncoderParameter(DrawingImaging.Encoder.Quality, 88L);
                        target.Save(ms, codec, encParams);
                    }
                    else
                    {
                        target.Save(ms, DrawingImaging.ImageFormat.Jpeg);
                    }
                    return ms.ToArray();
                }
            }
            finally
            {
                if (disposeTarget) target.Dispose();
            }
        }

        public static BitmapImage BytesToBitmapImage(byte[] bytes)
        {
            var bi = new BitmapImage();
            using (var ms = new MemoryStream(bytes))
            {
                bi.BeginInit();
                bi.CacheOption = BitmapCacheOption.OnLoad;
                bi.StreamSource = ms;
                bi.EndInit();
                bi.Freeze();
            }
            return bi;
        }

        public static string TypeLabel(string type)
        {
            if (type == "poll") return "投票題";
            if (type == "choice") return "選擇題";
            if (type == "short_answer") return "問答題";
            if (type == "rating") return "評分題";
            if (type == "hotspot") return "圖上點選";
            if (type == "handwriting") return "電寫題";
            if (type == "ordering") return "拖曳排序";
            if (type == "drag_drop") return "圖上配對";
            return type ?? "互動題";
        }
    }

    // =========================================================================
    // 1. Transparent Click-Through Stage (Bullets + Pinned + Buzzer/Draw Banner)
    // =========================================================================

    public class DanmakuStageWindow : Window
    {
        private readonly Canvas _bulletCanvas;
        private readonly StackPanel _topBanners;
        private int _laneCursor = 0;
        private const int LaneCount = 7;
        public double BulletFontSize { get; set; }

        public DanmakuStageWindow()
        {
            BulletFontSize = 28;
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            Topmost = true;
            ShowInTaskbar = false;
            ResizeMode = ResizeMode.NoResize;
            IsHitTestVisible = false;
            Left = 0;
            Top = 0;
            Width = SystemParameters.PrimaryScreenWidth;
            Height = SystemParameters.PrimaryScreenHeight;

            var root = new Grid { IsHitTestVisible = false };

            _bulletCanvas = new Canvas
            {
                Margin = new Thickness(0, 16, 0, 0),
                ClipToBounds = true,
                IsHitTestVisible = false
            };

            _topBanners = new StackPanel
            {
                HorizontalAlignment = HorizontalAlignment.Center,
                VerticalAlignment = VerticalAlignment.Top,
                Margin = new Thickness(0, 14, 0, 0),
                IsHitTestVisible = false
            };

            root.Children.Add(_bulletCanvas);
            root.Children.Add(_topBanners);
            Content = root;

            SourceInitialized += (s, e) => NativeWin32.MakeClickThroughTopmost(this);
        }

        public void UpdateTopBanners(List<DanmakuItem> pinnedItems, BuzzerDto buzzer, DrawDto activeDraw)
        {
            _topBanners.Children.Clear();

            if (buzzer != null && buzzer.status != "closed")
            {
                string titleText = buzzer.status == "open"
                    ? "⚡ 全班搶答開放中！" + (string.IsNullOrWhiteSpace(buzzer.prompt) ? "" : "  " + buzzer.prompt)
                    : "🎉 搶答成功：" + buzzer.winnerName + (buzzer.elapsedMs > 0 ? "（" + (buzzer.elapsedMs / 1000.0).ToString("0.00") + " 秒）" : "");
                _topBanners.Children.Add(BuildSpotlightPill(
                    titleText,
                    Color.FromArgb(240, 244, 63, 94),
                    Color.FromRgb(254, 240, 138),
                    26
                ));
            }

            if (activeDraw != null && !string.IsNullOrWhiteSpace(activeDraw.winnerName))
            {
                string drawText = "🎲 第 " + Math.Max(1, activeDraw.round) + " 輪幸運抽籤：恭喜「" + activeDraw.winnerName + "」！";
                _topBanners.Children.Add(BuildSpotlightPill(
                    drawText,
                    Color.FromArgb(240, 124, 58, 237),
                    Color.FromRgb(253, 224, 71),
                    26
                ));
            }

            if (pinnedItems != null)
            {
                foreach (var item in pinnedItems.Take(2))
                {
                    _topBanners.Children.Add(BuildSpotlightPill(
                        "📌 " + item.author + "：" + item.text,
                        Color.FromArgb(228, 49, 46, 129),
                        Color.FromRgb(251, 191, 36),
                        18
                    ));
                }
            }
        }

        private Border BuildSpotlightPill(string text, Color bg, Color borderColor, double fontSize)
        {
            var border = new Border
            {
                Background = new SolidColorBrush(bg),
                BorderBrush = new SolidColorBrush(borderColor),
                BorderThickness = new Thickness(2.2),
                CornerRadius = new CornerRadius(999),
                Padding = new Thickness(24, 9, 24, 9),
                Margin = new Thickness(0, 0, 0, 8),
                Effect = new DropShadowEffect
                {
                    Color = Colors.Black,
                    BlurRadius = 16,
                    ShadowDepth = 2,
                    Opacity = 0.65
                }
            };
            border.Child = new TextBlock
            {
                Text = text,
                Foreground = Brushes.White,
                FontSize = fontSize,
                FontWeight = FontWeights.ExtraBold,
                FontFamily = MacaronUI.MainFont,
                MaxWidth = SystemParameters.PrimaryScreenWidth * 0.78,
                TextTrimming = TextTrimming.CharacterEllipsis
            };
            return border;
        }

        public void SpawnBullet(DanmakuItem item)
        {
            if (string.IsNullOrWhiteSpace(item.text)) return;

            Color textColor = Colors.White;
            try
            {
                if (!string.IsNullOrWhiteSpace(item.color))
                {
                    var converted = ColorConverter.ConvertFromString(item.color);
                    if (converted is Color) textColor = (Color)converted;
                }
            }
            catch { }

            var pill = new Border
            {
                Background = new SolidColorBrush(Color.FromArgb(182, 49, 46, 129)),
                BorderBrush = new SolidColorBrush(Color.FromArgb(110, 255, 255, 255)),
                BorderThickness = new Thickness(1.2),
                CornerRadius = new CornerRadius(999),
                Padding = new Thickness(16, 5, 16, 5),
                IsHitTestVisible = false,
                Effect = new DropShadowEffect
                {
                    Color = Colors.Black,
                    BlurRadius = 10,
                    ShadowDepth = 2,
                    Opacity = 0.7
                }
            };

            var tb = new TextBlock
            {
                Text = item.author + "：" + item.text,
                Foreground = new SolidColorBrush(textColor),
                FontSize = BulletFontSize,
                FontWeight = FontWeights.ExtraBold,
                FontFamily = MacaronUI.MainFont
            };
            pill.Child = tb;

            pill.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
            double pillWidth = Math.Max(220, pill.DesiredSize.Width + 24);

            int lane = (_laneCursor++) % LaneCount;
            double laneTop = 68 + lane * (BulletFontSize + 24);

            Canvas.SetTop(pill, laneTop);
            Canvas.SetLeft(pill, SystemParameters.PrimaryScreenWidth + 20);
            _bulletCanvas.Children.Add(pill);

            double durationSec = Math.Max(9.0, Math.Min(15.0, 10.5 + item.text.Length * 0.08));
            var anim = new DoubleAnimation
            {
                From = SystemParameters.PrimaryScreenWidth + 20,
                To = -pillWidth - 60,
                Duration = TimeSpan.FromSeconds(durationSec)
            };
            anim.Completed += (s, e) => _bulletCanvas.Children.Remove(pill);
            pill.BeginAnimation(Canvas.LeftProperty, anim);
        }
    }

    // =========================================================================
    // 2. Native Region Snipping Overlay (Clean PPT Area Capture)
    // =========================================================================

    public class RegionSnipWindow : Window
    {
        private readonly Drawing.Bitmap _fullScreenBmp;
        private readonly Rectangle _selectionRect;
        private Point? _startPt;
        public Drawing.Bitmap CroppedResult { get; private set; }

        public RegionSnipWindow(Drawing.Bitmap fullScreenBmp)
        {
            _fullScreenBmp = fullScreenBmp;
            WindowStyle = WindowStyle.None;
            AllowsTransparency = false;
            Topmost = true;
            ShowInTaskbar = false;
            ResizeMode = ResizeMode.NoResize;
            Cursor = Cursors.Cross;
            Left = 0;
            Top = 0;
            Width = SystemParameters.PrimaryScreenWidth;
            Height = SystemParameters.PrimaryScreenHeight;

            var grid = new Grid();
            var bgImg = new Image
            {
                Source = AppHelpers.BytesToBitmapImage(AppHelpers.BitmapToJpegBytes(fullScreenBmp, fullScreenBmp.Width)),
                Stretch = Stretch.Fill
            };
            grid.Children.Add(bgImg);

            var dim = new Border { Background = new SolidColorBrush(Color.FromArgb(95, 49, 46, 129)) };
            grid.Children.Add(dim);

            var hint = new Border
            {
                Background = new SolidColorBrush(Color.FromArgb(238, 255, 252, 248)),
                BorderBrush = new SolidColorBrush(MacaronUI.RoseAccent),
                BorderThickness = new Thickness(2),
                CornerRadius = new CornerRadius(999),
                Padding = new Thickness(18, 8, 18, 8),
                HorizontalAlignment = HorizontalAlignment.Center,
                VerticalAlignment = VerticalAlignment.Top,
                Margin = new Thickness(0, 20, 0, 0),
                IsHitTestVisible = false,
                Child = new TextBlock
                {
                    Text = "✂️ 拖曳框選要出題的簡報區域（按 Esc 取消）",
                    Foreground = new SolidColorBrush(MacaronUI.InkDark),
                    FontSize = 15,
                    FontWeight = FontWeights.Bold,
                    FontFamily = MacaronUI.MainFont
                }
            };
            grid.Children.Add(hint);

            var canvas = new Canvas { Background = Brushes.Transparent };
            _selectionRect = new Rectangle
            {
                Stroke = new SolidColorBrush(MacaronUI.RoseAccent),
                StrokeThickness = 2.8,
                Fill = new SolidColorBrush(Color.FromArgb(45, 244, 114, 182)),
                Visibility = Visibility.Collapsed
            };
            canvas.Children.Add(_selectionRect);
            grid.Children.Add(canvas);

            Content = grid;

            KeyDown += (s, e) =>
            {
                if (e.Key == Key.Escape)
                {
                    DialogResult = false;
                    Close();
                }
            };

            MouseLeftButtonDown += (s, e) =>
            {
                _startPt = e.GetPosition(canvas);
                Canvas.SetLeft(_selectionRect, _startPt.Value.X);
                Canvas.SetTop(_selectionRect, _startPt.Value.Y);
                _selectionRect.Width = 0;
                _selectionRect.Height = 0;
                _selectionRect.Visibility = Visibility.Visible;
                CaptureMouse();
            };

            MouseMove += (s, e) =>
            {
                if (!_startPt.HasValue) return;
                var cur = e.GetPosition(canvas);
                double x = Math.Min(_startPt.Value.X, cur.X);
                double y = Math.Min(_startPt.Value.Y, cur.Y);
                double w = Math.Abs(cur.X - _startPt.Value.X);
                double h = Math.Abs(cur.Y - _startPt.Value.Y);
                Canvas.SetLeft(_selectionRect, x);
                Canvas.SetTop(_selectionRect, y);
                _selectionRect.Width = w;
                _selectionRect.Height = h;
            };

            MouseLeftButtonUp += (s, e) =>
            {
                if (!_startPt.HasValue) return;
                ReleaseMouseCapture();
                var end = e.GetPosition(canvas);
                double x = Math.Min(_startPt.Value.X, end.X);
                double y = Math.Min(_startPt.Value.Y, end.Y);
                double w = Math.Abs(end.X - _startPt.Value.X);
                double h = Math.Abs(end.Y - _startPt.Value.Y);
                _startPt = null;

                if (w > 12 && h > 12)
                {
                    double scaleX = _fullScreenBmp.Width / Math.Max(1.0, ActualWidth);
                    double scaleY = _fullScreenBmp.Height / Math.Max(1.0, ActualHeight);
                    int rx = Math.Max(0, Math.Min(_fullScreenBmp.Width - 1, (int)Math.Round(x * scaleX)));
                    int ry = Math.Max(0, Math.Min(_fullScreenBmp.Height - 1, (int)Math.Round(y * scaleY)));
                    int rw = Math.Min(_fullScreenBmp.Width - rx, (int)Math.Round(w * scaleX));
                    int rh = Math.Min(_fullScreenBmp.Height - ry, (int)Math.Round(h * scaleY));
                    if (rw >= 4 && rh >= 4)
                    {
                        CroppedResult = _fullScreenBmp.Clone(new Drawing.Rectangle(rx, ry, rw, rh), _fullScreenBmp.PixelFormat);
                        DialogResult = true;
                    }
                    else
                    {
                        DialogResult = false;
                    }
                }
                else
                {
                    DialogResult = false;
                }
                Close();
            };
        }
    }

    // =========================================================================
    // 3. On-Demand Macaron QR Code Popup Window
    // =========================================================================

    public class QrPopupWindow : Window
    {
        public QrPopupWindow(string origin, string wallId, string title, string joinUrl)
        {
            Title = "WallPlus 掃碼加入";
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            Topmost = true;
            ShowInTaskbar = false;
            SizeToContent = SizeToContent.WidthAndHeight;
            WindowStartupLocation = WindowStartupLocation.CenterScreen;

            var card = new Border
            {
                Background = new SolidColorBrush(MacaronUI.CreamBg),
                BorderBrush = new SolidColorBrush(MacaronUI.LavenderBorder),
                BorderThickness = new Thickness(2),
                CornerRadius = new CornerRadius(24),
                Padding = new Thickness(22),
                Effect = new DropShadowEffect { Color = Color.FromRgb(109, 40, 217), BlurRadius = 24, Opacity = 0.25 }
            };

            var sp = new StackPanel { Width = 280 };
            var hdr = new DockPanel { Margin = new Thickness(0, 0, 0, 12) };
            var closeBtn = MacaronUI.MakePillButton("✕", MacaronUI.RoseBg, MacaronUI.CoralAccent, 14, new Thickness(8, 3, 8, 3), 12);
            closeBtn.Click += (s, e) => Close();
            DockPanel.SetDock(closeBtn, Dock.Right);
            hdr.Children.Add(closeBtn);
            hdr.Children.Add(new TextBlock
            {
                Text = "📱 掃描加入互動牆",
                Foreground = new SolidColorBrush(MacaronUI.InkDark),
                FontSize = 15,
                FontWeight = FontWeights.ExtraBold,
                VerticalAlignment = VerticalAlignment.Center,
                FontFamily = MacaronUI.MainFont
            });
            sp.Children.Add(hdr);

            var qrWrap = new Border
            {
                Background = Brushes.White,
                BorderBrush = new SolidColorBrush(MacaronUI.LavenderBg),
                BorderThickness = new Thickness(2),
                CornerRadius = new CornerRadius(18),
                Padding = new Thickness(10),
                HorizontalAlignment = HorizontalAlignment.Center,
                Width = 244,
                Height = 244
            };
            var qrGrid = new Grid();
            var qrLoading = new TextBlock
            {
                Text = "載入 QR Code 中...",
                Foreground = new SolidColorBrush(MacaronUI.InkMuted),
                FontSize = 12,
                HorizontalAlignment = HorizontalAlignment.Center,
                VerticalAlignment = VerticalAlignment.Center,
                FontFamily = MacaronUI.MainFont
            };
            var qrImg = new Image { Width = 220, Height = 220, Stretch = Stretch.Uniform };
            qrGrid.Children.Add(qrLoading);
            qrGrid.Children.Add(qrImg);

            // Centered WallPlus icon badge overlaid on H-ECC QR Code
            var qrLogoBadge = new Border
            {
                Width = 46,
                Height = 46,
                CornerRadius = new CornerRadius(12),
                Background = Brushes.White,
                BorderBrush = new SolidColorBrush(MacaronUI.LavenderBorder),
                BorderThickness = new Thickness(2),
                HorizontalAlignment = HorizontalAlignment.Center,
                VerticalAlignment = VerticalAlignment.Center,
                Visibility = Visibility.Collapsed,
                Effect = new DropShadowEffect { Color = Colors.Black, BlurRadius = 6, ShadowDepth = 1, Opacity = 0.2 }
            };
            UIElement qrLogoContent = null;
            try
            {
                string iconPath = System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "icon.png");
                if (File.Exists(iconPath))
                {
                    qrLogoContent = new Image
                    {
                        Source = new BitmapImage(new Uri(iconPath, UriKind.Absolute)),
                        Width = 34,
                        Height = 34,
                        Stretch = Stretch.Uniform
                    };
                }
            }
            catch { }
            if (qrLogoContent == null)
            {
                qrLogoContent = new Border
                {
                    Width = 36,
                    Height = 36,
                    CornerRadius = new CornerRadius(9),
                    Background = MacaronUI.MakeBallGradient(),
                    Child = new TextBlock
                    {
                        Text = "W+",
                        Foreground = Brushes.White,
                        FontSize = 15,
                        FontWeight = FontWeights.Black,
                        HorizontalAlignment = HorizontalAlignment.Center,
                        VerticalAlignment = VerticalAlignment.Center,
                        FontFamily = new FontFamily("Segoe UI")
                    }
                };
            }
            qrLogoBadge.Child = qrLogoContent;
            qrGrid.Children.Add(qrLogoBadge);
            qrWrap.Child = qrGrid;
            sp.Children.Add(qrWrap);

            string targetJoin = string.IsNullOrWhiteSpace(joinUrl) ? (origin.TrimEnd('/') + "/wall/" + wallId) : joinUrl;
            string qrUrl = origin.TrimEnd('/') + "/api/overlay/qr?url=" + Uri.EscapeDataString(targetJoin);
            Loaded += async (s, e) =>
            {
                try
                {
                    using (var wc = new WebClient())
                    {
                        byte[] png = await wc.DownloadDataTaskAsync(qrUrl);
                        qrImg.Source = AppHelpers.BytesToBitmapImage(png);
                        qrLoading.Visibility = Visibility.Collapsed;
                        qrLogoBadge.Visibility = Visibility.Visible;
                    }
                }
                catch
                {
                    qrLoading.Text = "QR 載入失敗，請直接輸入代碼";
                }
            };

            sp.Children.Add(new TextBlock
            {
                Text = title ?? "",
                Foreground = new SolidColorBrush(MacaronUI.InkDark),
                FontSize = 13,
                FontWeight = FontWeights.Bold,
                TextAlignment = TextAlignment.Center,
                TextTrimming = TextTrimming.CharacterEllipsis,
                Margin = new Thickness(0, 12, 0, 4),
                FontFamily = MacaronUI.MainFont
            });
            var codePill = new Border
            {
                Background = new SolidColorBrush(MacaronUI.LavenderBg),
                CornerRadius = new CornerRadius(12),
                Padding = new Thickness(12, 5, 12, 5),
                HorizontalAlignment = HorizontalAlignment.Center,
                Child = new TextBlock
                {
                    Text = "課堂代碼：" + wallId,
                    Foreground = new SolidColorBrush(MacaronUI.LavenderAccent),
                    FontSize = 17,
                    FontWeight = FontWeights.Black,
                    FontFamily = new FontFamily("Consolas, Microsoft JhengHei UI")
                }
            };
            sp.Children.Add(codePill);

            card.Child = sp;
            Content = card;
            MouseLeftButtonDown += (s, e) => { try { DragMove(); } catch { } };
            KeyDown += (s, e) => { if (e.Key == Key.Escape) Close(); };
        }
    }

    // =========================================================================
    // 4. Minimal Floating Macaron W+ Icon Ball (54x54px, Double-Click to Expand!)
    // =========================================================================

    public class FloatingIconBallWindow : Window
    {
        private readonly Border _badge;
        private readonly TextBlock _badgeText;
        private readonly Border _ring;
        public event Action ExpandRequested;
        public event Action ToggleBulletsRequested;
        public event Action ShowQrRequested;
        public event Action SwitchWallRequested;
        public event Action ExitRequested;

        public FloatingIconBallWindow()
        {
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            Topmost = true;
            ShowInTaskbar = false;
            ResizeMode = ResizeMode.NoResize;
            Width = 68;
            Height = 68;
            Left = SystemParameters.WorkArea.Right - 88;
            Top = SystemParameters.WorkArea.Bottom - 110;

            var grid = new Grid { Width = 68, Height = 68 };

            _ring = new Border
            {
                Width = 54,
                Height = 54,
                CornerRadius = new CornerRadius(27),
                Background = MacaronUI.MakeBallGradient(),
                BorderBrush = new SolidColorBrush(Color.FromArgb(245, 255, 255, 255)),
                BorderThickness = new Thickness(2.5),
                Cursor = Cursors.Hand,
                ToolTip = "WallPlus 主控台（快點兩下展開互動功能／拖曳移動／右鍵選單）",
                Effect = new DropShadowEffect
                {
                    Color = Color.FromRgb(124, 58, 237),
                    BlurRadius = 14,
                    ShadowDepth = 2,
                    Opacity = 0.42
                }
            };

            UIElement iconContent = null;
            try
            {
                string exeDir = AppDomain.CurrentDomain.BaseDirectory;
                string iconPath = System.IO.Path.Combine(exeDir, "icon.png");
                if (File.Exists(iconPath))
                {
                    var bi = new BitmapImage(new Uri(iconPath, UriKind.Absolute));
                    iconContent = new Image
                    {
                        Source = bi,
                        Width = 34,
                        Height = 34,
                        Stretch = Stretch.Uniform
                    };
                }
            }
            catch { }

            if (iconContent == null)
            {
                iconContent = new TextBlock
                {
                    Text = "W+",
                    Foreground = Brushes.White,
                    FontSize = 20,
                    FontWeight = FontWeights.Black,
                    HorizontalAlignment = HorizontalAlignment.Center,
                    VerticalAlignment = VerticalAlignment.Center,
                    FontFamily = new FontFamily("Segoe UI")
                };
            }
            _ring.Child = iconContent;
            grid.Children.Add(_ring);

            _badgeText = new TextBlock
            {
                Text = "",
                Foreground = Brushes.White,
                FontSize = 10,
                FontWeight = FontWeights.Black,
                HorizontalAlignment = HorizontalAlignment.Center,
                VerticalAlignment = VerticalAlignment.Center,
                FontFamily = new FontFamily("Segoe UI")
            };
            _badge = new Border
            {
                MinWidth = 20,
                Height = 20,
                Padding = new Thickness(4, 0, 4, 0),
                CornerRadius = new CornerRadius(10),
                Background = new SolidColorBrush(MacaronUI.MintAccent),
                BorderBrush = Brushes.White,
                BorderThickness = new Thickness(1.5),
                HorizontalAlignment = HorizontalAlignment.Right,
                VerticalAlignment = VerticalAlignment.Bottom,
                Margin = new Thickness(0, 0, 3, 3),
                Visibility = Visibility.Collapsed,
                Child = _badgeText
            };
            grid.Children.Add(_badge);

            Content = grid;

            var ctx = new ContextMenu();
            var mExpand = new MenuItem { Header = "⚡ 展開主控台（或快點兩下）" };
            mExpand.Click += (s, e) => { if (ExpandRequested != null) ExpandRequested(); };
            var mBullets = new MenuItem { Header = "💬 開啟／關閉飄浮彈幕" };
            mBullets.Click += (s, e) => { if (ToggleBulletsRequested != null) ToggleBulletsRequested(); };
            var mQr = new MenuItem { Header = "📱 顯示掃碼 QR Code" };
            mQr.Click += (s, e) => { if (ShowQrRequested != null) ShowQrRequested(); };
            var mSwitch = new MenuItem { Header = "🔄 切換課堂／重新配對" };
            mSwitch.Click += (s, e) => { if (SwitchWallRequested != null) SwitchWallRequested(); };
            var mExit = new MenuItem { Header = "✖ 結束 WallPlus 主控台" };
            mExit.Click += (s, e) => { if (ExitRequested != null) ExitRequested(); };
            ctx.Items.Add(mExpand);
            ctx.Items.Add(mBullets);
            ctx.Items.Add(mQr);
            ctx.Items.Add(new Separator());
            ctx.Items.Add(mSwitch);
            ctx.Items.Add(mExit);
            _ring.ContextMenu = ctx;

            _ring.MouseLeftButtonDown += (s, e) =>
            {
                if (e.ClickCount == 2)
                {
                    if (ExpandRequested != null) ExpandRequested();
                    return;
                }
                try { DragMove(); } catch { }
            };

            SourceInitialized += (s, e) => NativeWin32.MakeToolTopmost(this);
        }

        public void UpdateBadge(ActiveActivityDto act, BuzzerDto buzzer)
        {
            if (act != null && act.status != "closed")
            {
                _badge.Background = new SolidColorBrush(MacaronUI.MintAccent);
                _badgeText.Text = act.responseCount.ToString();
                _badge.Visibility = Visibility.Visible;
            }
            else if (buzzer != null && buzzer.status == "open")
            {
                _badge.Background = new SolidColorBrush(MacaronUI.CoralAccent);
                _badgeText.Text = "⚡";
                _badge.Visibility = Visibility.Visible;
            }
            else
            {
                _badge.Visibility = Visibility.Collapsed;
            }
        }
    }

    // =========================================================================
    // 5. Expanded All-in-One Macaron Control Studio Window (Over PPT!)
    // =========================================================================

    public class ControlStudioWindow : Window
    {
        private readonly WallplusApiClient _api;
        private readonly DanmakuStageWindow _stage;
        private StudioStateDto _state;

        // Top status
        private readonly TextBlock _headerTitle;
        private readonly TextBlock _headerSub;
        private readonly Button _btnBullets;
        private readonly TextBlock _statusToast;

        // Auth & Active bars
        private readonly Border _authBanner;
        private readonly Border _activeBar;
        private readonly TextBlock _activeBarText;

        // Tabs
        private readonly StackPanel _bankListPanel;
        private readonly StackPanel _danmakuListPanel;
        private readonly TextBlock _bankEmptyHint;

        // Quick Capture Tab controls
        private byte[] _capturedJpg;
        private readonly Image _capturePreview;
        private readonly TextBlock _captureHint;
        private readonly TextBox _quickTitleBox;
        private readonly ComboBox _quickTypeCombo;
        private readonly StackPanel _quickOptionsWrap;
        private readonly ComboBox _quickOptCountCombo;
        private readonly Button _btnStyleAlpha;
        private readonly Button _btnStyleNum;
        private bool _quickUseNumbers = false;
        private readonly CheckBox _quickMultiCheck;
        private readonly WrapPanel _quickCorrectPanel;
        private readonly List<CheckBox> _correctCheckboxes = new List<CheckBox>();
        private bool _updatingCheckboxes = false;
        private readonly StackPanel _quickRatingWrap;
        private readonly ComboBox _quickRatingCombo;

        // Games Tab controls
        private readonly TextBlock _onlineCountText;
        private readonly CheckBox _excludeDrawnCheck;
        private readonly TextBlock _drawResultText;
        private readonly Button _drawBonusBtn;
        private readonly TextBox _buzzerPromptBox;
        private readonly TextBlock _buzzerStatusText;
        private readonly Button _buzzerBonusBtn;
        private readonly HashSet<string> _drawnUids = new HashSet<string>();
        private int _drawRound = 0;

        public bool BulletsEnabled { get; private set; }
        public event Action CollapseRequested;
        public event Action ShowQrRequested;
        public event Action SwitchWallRequested;
        public event Action ExitRequested;
        public event Action ForceRefreshRequested;

        public ControlStudioWindow(WallplusApiClient api, DanmakuStageWindow stage)
        {
            _api = api;
            _stage = stage;
            BulletsEnabled = true;

            Title = "WallPlus 主控台";
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            Topmost = true;
            ShowInTaskbar = false;
            Width = 480;
            Height = 625;
            Left = Math.Max(20, SystemParameters.WorkArea.Right - 500);
            Top = Math.Max(20, SystemParameters.WorkArea.Top + 36);

            var outer = new Border
            {
                Background = new SolidColorBrush(MacaronUI.CreamBg),
                BorderBrush = new SolidColorBrush(MacaronUI.LavenderBorder),
                BorderThickness = new Thickness(1.8),
                CornerRadius = new CornerRadius(24),
                Effect = new DropShadowEffect
                {
                    Color = Color.FromRgb(109, 40, 217),
                    BlurRadius = 26,
                    ShadowDepth = 4,
                    Opacity = 0.22
                }
            };

            var root = new DockPanel();

            // --- Soft Macaron Gradient Header Bar ---
            var header = new Border
            {
                Background = MacaronUI.MakeHeaderGradient(),
                BorderBrush = new SolidColorBrush(Color.FromRgb(233, 213, 255)),
                BorderThickness = new Thickness(0, 0, 0, 1),
                CornerRadius = new CornerRadius(22, 22, 0, 0),
                Padding = new Thickness(16, 11, 12, 11),
                Cursor = Cursors.SizeAll
            };
            header.MouseLeftButtonDown += (s, e) =>
            {
                if (e.ClickCount == 2)
                {
                    if (CollapseRequested != null) CollapseRequested();
                    return;
                }
                try { DragMove(); } catch { }
            };

            var hdrDock = new DockPanel();
            var hdrBtns = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };

            var btnQr = MacaronUI.MakePillButton("QR", Colors.White, MacaronUI.InkDark, 10, new Thickness(9, 4, 9, 4), 11);
            btnQr.Margin = new Thickness(4, 0, 0, 0);
            btnQr.ToolTip = "顯示加入 QR Code";
            btnQr.Click += (s, e) => { if (ShowQrRequested != null) ShowQrRequested(); };

            _btnBullets = MacaronUI.MakePillButton("💬 開", MacaronUI.MintAccent, Colors.White, 10, new Thickness(9, 4, 9, 4), 11);
            _btnBullets.Margin = new Thickness(4, 0, 0, 0);
            _btnBullets.ToolTip = "開關飄浮彈幕";
            _btnBullets.Click += (s, e) => ToggleBullets();

            var btnWeb = MacaronUI.MakePillButton("🌐", Colors.White, MacaronUI.InkDark, 10, new Thickness(8, 4, 8, 4), 11);
            btnWeb.Margin = new Thickness(4, 0, 0, 0);
            btnWeb.ToolTip = "在瀏覽器開啟大屏投影";
            btnWeb.Click += (s, e) =>
            {
                try
                {
                    if (AppHelpers.IsAllowedOrigin(_api.Origin) && AppHelpers.IsValidWallId(_api.WallId))
                    {
                        Process.Start(_api.Origin.TrimEnd('/') + "/wall/" + _api.WallId + "/live");
                    }
                }
                catch { }
            };

            var btnLogout = MacaronUI.MakePillButton("登出", MacaronUI.RoseBg, MacaronUI.CoralAccent, 10, new Thickness(8, 4, 8, 4), 10.5);
            btnLogout.Margin = new Thickness(4, 0, 0, 0);
            btnLogout.ToolTip = "清除本機已儲存的講師授權（公用電腦下課必按）";
            btnLogout.Click += (s, e) =>
            {
                var confirm = MessageBox.Show(
                    "確定要清除本機儲存的講師授權並返回連線視窗嗎？",
                    "清除授權",
                    MessageBoxButton.YesNo,
                    MessageBoxImage.Question
                );
                if (confirm == MessageBoxResult.Yes)
                {
                    AppHelpers.ClearSession();
                    _api.ApiKey = "";
                    _api.RefreshToken = "";
                    _api.ResetAuthCache();
                    if (SwitchWallRequested != null) SwitchWallRequested();
                }
            };

            var btnMin = MacaronUI.MakePillButton("—", MacaronUI.LavenderAccent, Colors.White, 10, new Thickness(10, 4, 10, 4), 11);
            btnMin.Margin = new Thickness(4, 0, 0, 0);
            btnMin.ToolTip = "縮小回 W+ 懸浮球";
            btnMin.Click += (s, e) => { if (CollapseRequested != null) CollapseRequested(); };

            hdrBtns.Children.Add(btnQr);
            hdrBtns.Children.Add(_btnBullets);
            hdrBtns.Children.Add(btnWeb);
            hdrBtns.Children.Add(btnLogout);
            hdrBtns.Children.Add(btnMin);
            DockPanel.SetDock(hdrBtns, Dock.Right);
            hdrDock.Children.Add(hdrBtns);

            var titleStack = new StackPanel();
            _headerTitle = new TextBlock
            {
                Text = "WallPlus 主控台",
                Foreground = new SolidColorBrush(MacaronUI.InkDark),
                FontSize = 15,
                FontWeight = FontWeights.ExtraBold,
                TextTrimming = TextTrimming.CharacterEllipsis,
                FontFamily = MacaronUI.MainFont
            };
            _headerSub = new TextBlock
            {
                Text = "代碼：" + _api.WallId + (_api.HasInstructorAuth ? " · ✅ 講師已授權" : " · 未配對"),
                Foreground = new SolidColorBrush(MacaronUI.InkMuted),
                FontSize = 11,
                FontWeight = FontWeights.SemiBold,
                FontFamily = MacaronUI.MainFont
            };
            titleStack.Children.Add(_headerTitle);
            titleStack.Children.Add(_headerSub);
            hdrDock.Children.Add(titleStack);
            header.Child = hdrDock;
            DockPanel.SetDock(header, Dock.Top);
            root.Children.Add(header);

            // --- Butter-Lemon Instructor Auth Pairing Banner ---
            _authBanner = new Border
            {
                Background = new SolidColorBrush(MacaronUI.ButterBg),
                BorderBrush = new SolidColorBrush(MacaronUI.ButterBorder),
                BorderThickness = new Thickness(0, 0, 0, 1),
                Padding = new Thickness(12, 8, 12, 8),
                Visibility = _api.HasInstructorAuth ? Visibility.Collapsed : Visibility.Visible
            };
            var authDock = new DockPanel();
            var pasteAuthBtn = MacaronUI.MakePillButton("📋 一鍵貼上連線碼授權", MacaronUI.ButterAccent, Colors.White, 10, new Thickness(10, 5, 10, 5), 11);
            pasteAuthBtn.Click += (s, e) => TryPastePairingFromClipboard();
            DockPanel.SetDock(pasteAuthBtn, Dock.Right);
            authDock.Children.Add(pasteAuthBtn);
            authDock.Children.Add(new TextBlock
            {
                Text = "🔑 尚未授權講師（請先在網頁複製連線碼）",
                Foreground = new SolidColorBrush(MacaronUI.ButterInk),
                FontSize = 11.5,
                FontWeight = FontWeights.Bold,
                VerticalAlignment = VerticalAlignment.Center,
                TextTrimming = TextTrimming.CharacterEllipsis,
                FontFamily = MacaronUI.MainFont
            });
            _authBanner.Child = authDock;
            DockPanel.SetDock(_authBanner, Dock.Top);
            root.Children.Add(_authBanner);

            // --- Mint Active Activity Live Monitor Strip ---
            _activeBar = new Border
            {
                Background = new SolidColorBrush(MacaronUI.MintBg),
                BorderBrush = new SolidColorBrush(MacaronUI.MintBorder),
                BorderThickness = new Thickness(0, 0, 0, 1),
                Padding = new Thickness(12, 8, 12, 8),
                Visibility = Visibility.Collapsed
            };
            var activeDock = new DockPanel();
            var actBtns = new StackPanel { Orientation = Orientation.Horizontal };
            var btnReveal = MacaronUI.MakePillButton("👁 揭曉", MacaronUI.ButterAccent, Colors.White, 9, new Thickness(9, 4, 9, 4), 11);
            btnReveal.Margin = new Thickness(4, 0, 0, 0);
            btnReveal.Click += async (s, e) => await HandleRevealOrCloseAsync("reveal_activity");
            var btnCloseAct = MacaronUI.MakePillButton("⏹ 結束", MacaronUI.CoralAccent, Colors.White, 9, new Thickness(9, 4, 9, 4), 11);
            btnCloseAct.Margin = new Thickness(4, 0, 0, 0);
            btnCloseAct.Click += async (s, e) => await HandleRevealOrCloseAsync("close_activity");
            actBtns.Children.Add(btnReveal);
            actBtns.Children.Add(btnCloseAct);
            DockPanel.SetDock(actBtns, Dock.Right);
            activeDock.Children.Add(actBtns);

            _activeBarText = new TextBlock
            {
                Text = "",
                Foreground = new SolidColorBrush(MacaronUI.MintInk),
                FontSize = 12,
                FontWeight = FontWeights.ExtraBold,
                VerticalAlignment = VerticalAlignment.Center,
                TextTrimming = TextTrimming.CharacterEllipsis,
                FontFamily = MacaronUI.MainFont
            };
            activeDock.Children.Add(_activeBarText);
            _activeBar.Child = activeDock;
            DockPanel.SetDock(_activeBar, Dock.Top);
            root.Children.Add(_activeBar);

            // --- Bottom Status Toast ---
            var statusBorder = new Border
            {
                Background = new SolidColorBrush(Color.FromRgb(249, 245, 255)),
                CornerRadius = new CornerRadius(0, 0, 22, 22),
                Padding = new Thickness(14, 7, 14, 8)
            };
            _statusToast = new TextBlock
            {
                Text = "✨ 提示：快點兩下標題列或按「—」即可縮回極簡 W+ 懸浮球",
                Foreground = new SolidColorBrush(MacaronUI.InkMuted),
                FontSize = 11,
                FontWeight = FontWeights.SemiBold,
                TextTrimming = TextTrimming.CharacterEllipsis,
                FontFamily = MacaronUI.MainFont
            };
            statusBorder.Child = _statusToast;
            DockPanel.SetDock(statusBorder, Dock.Bottom);
            root.Children.Add(statusBorder);

            // --- Macaron Pill TabControl ---
            var tabs = new TabControl
            {
                Background = Brushes.Transparent,
                BorderThickness = new Thickness(0),
                Margin = new Thickness(12, 10, 12, 4),
                ItemContainerStyle = MacaronUI.CreateMacaronTabItemStyle()
            };

            // ================= TAB 1: Question Bank (Projector-Safe) =================
            var bankRoot = new DockPanel { Margin = new Thickness(2) };
            var bankInfo = new Border
            {
                Background = new SolidColorBrush(MacaronUI.MintBg),
                BorderBrush = new SolidColorBrush(MacaronUI.MintBorder),
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(12),
                Padding = new Thickness(11, 8, 11, 8),
                Margin = new Thickness(0, 0, 0, 10)
            };
            bankInfo.Child = new TextBlock
            {
                Text = "🙈 投影防雷中：僅顯示題目與題型，絕不洩漏正解與備註。點「▶ 派題」立即推送全班！",
                Foreground = new SolidColorBrush(MacaronUI.MintInk),
                FontSize = 11.5,
                FontWeight = FontWeights.SemiBold,
                TextWrapping = TextWrapping.Wrap,
                FontFamily = MacaronUI.MainFont
            };
            DockPanel.SetDock(bankInfo, Dock.Top);
            bankRoot.Children.Add(bankInfo);

            _bankEmptyHint = new TextBlock
            {
                Text = "目前題庫還沒有題目 🍬\n請先在網頁版「題庫／出題 → 存入題庫」備課，\n或切換到「📸 秒截出題」直接擷取 PPT 出題！",
                Foreground = new SolidColorBrush(MacaronUI.InkMuted),
                FontSize = 12.5,
                LineHeight = 22,
                TextWrapping = TextWrapping.Wrap,
                TextAlignment = TextAlignment.Center,
                Margin = new Thickness(16, 48, 16, 0),
                FontFamily = MacaronUI.MainFont
            };
            _bankListPanel = new StackPanel();
            var bankScroll = new ScrollViewer
            {
                VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
                Content = _bankListPanel
            };
            var bankGrid = new Grid();
            bankGrid.Children.Add(bankScroll);
            bankGrid.Children.Add(_bankEmptyHint);
            bankRoot.Children.Add(bankGrid);

            tabs.Items.Add(new TabItem { Header = "📚 題庫派題", Content = bankRoot });

            // ================= TAB 2: Native Quick Capture & Launch =================
            var capScroll = new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto };
            var capPanel = new StackPanel { Margin = new Thickness(2) };

            var capBtnRow = new WrapPanel { Margin = new Thickness(0, 0, 0, 8) };
            var btnFullCap = MakeActionBtn("📸 擷取全螢幕 PPT", MacaronUI.LavenderAccent, Colors.White);
            btnFullCap.Click += async (s, e) => await CaptureFullScreenAsync();
            var btnSnipCap = MakeActionBtn("✂️ 框選區域截圖", MacaronUI.RoseAccent, Colors.White);
            btnSnipCap.Click += async (s, e) => await CaptureRegionAsync();
            var btnClearCap = MakeActionBtn("清除", MacaronUI.LavenderBg, MacaronUI.InkDark);
            btnClearCap.Click += (s, e) => ClearCapture();
            capBtnRow.Children.Add(btnFullCap);
            capBtnRow.Children.Add(btnSnipCap);
            capBtnRow.Children.Add(btnClearCap);
            capPanel.Children.Add(capBtnRow);

            var previewBox = new Border
            {
                Height = 128,
                Background = new SolidColorBrush(Color.FromRgb(248, 246, 255)),
                BorderBrush = new SolidColorBrush(MacaronUI.LavenderBorder),
                BorderThickness = new Thickness(1.3),
                CornerRadius = new CornerRadius(14),
                Margin = new Thickness(0, 0, 0, 10)
            };
            var prevGrid = new Grid();
            _capturePreview = new Image { Stretch = Stretch.Uniform };
            _captureHint = new TextBlock
            {
                Text = "尚無截圖（點上方按鈕免切視窗直接擷取 PPT 畫面）",
                Foreground = new SolidColorBrush(MacaronUI.InkMuted),
                FontSize = 11.5,
                HorizontalAlignment = HorizontalAlignment.Center,
                VerticalAlignment = VerticalAlignment.Center,
                FontFamily = MacaronUI.MainFont
            };
            prevGrid.Children.Add(_capturePreview);
            prevGrid.Children.Add(_captureHint);
            previewBox.Child = prevGrid;
            capPanel.Children.Add(previewBox);

            capPanel.Children.Add(MakeLabel("題目標題（可留空自動帶入題型）"));
            capPanel.Children.Add(MacaronUI.MakeRoundedInput(out _quickTitleBox, ""));

            capPanel.Children.Add(MakeLabel("題型"));
            _quickTypeCombo = new ComboBox
            {
                Margin = new Thickness(0, 0, 0, 8),
                Height = 32,
                FontFamily = MacaronUI.MainFont,
                FontSize = 12.5
            };
            _quickTypeCombo.Items.Add(new ComboBoxItem { Content = "📊 投票題（長條圖）", Tag = "poll" });
            _quickTypeCombo.Items.Add(new ComboBoxItem { Content = "✅ 選擇題（設正解加分）", Tag = "choice" });
            _quickTypeCombo.Items.Add(new ComboBoxItem { Content = "💬 問答題（文字雲）", Tag = "short_answer" });
            _quickTypeCombo.Items.Add(new ComboBoxItem { Content = "⭐ 評分題（1-5 / 1-10）", Tag = "rating" });
            _quickTypeCombo.Items.Add(new ComboBoxItem { Content = "📍 圖上點選（需截圖）", Tag = "hotspot" });
            _quickTypeCombo.Items.Add(new ComboBoxItem { Content = "✏️ 電寫題（畫布圈畫）", Tag = "handwriting" });
            _quickTypeCombo.SelectedIndex = 0;
            _quickTypeCombo.SelectionChanged += (s, e) => RefreshQuickTypeUI();
            capPanel.Children.Add(_quickTypeCombo);

            // Poll / Choice options (with ABC / 123 toggle + strict single-select!)
            _quickOptionsWrap = new StackPanel { Margin = new Thickness(0, 0, 0, 8) };
            var optRow = new WrapPanel { Margin = new Thickness(0, 0, 0, 8) };
            optRow.Children.Add(new TextBlock
            {
                Text = "選項數：",
                Foreground = new SolidColorBrush(MacaronUI.InkDark),
                FontSize = 12,
                FontWeight = FontWeights.Bold,
                VerticalAlignment = VerticalAlignment.Center,
                FontFamily = MacaronUI.MainFont
            });
            _quickOptCountCombo = new ComboBox { Width = 54, Height = 26, Margin = new Thickness(2, 0, 10, 0) };
            foreach (int n in new[] { 2, 3, 4, 5, 6 }) _quickOptCountCombo.Items.Add(n);
            _quickOptCountCombo.SelectedIndex = 2; // 4
            _quickOptCountCombo.SelectionChanged += (s, e) => RebuildCorrectCheckboxes();
            optRow.Children.Add(_quickOptCountCombo);

            // ABC vs 123 pill toggle
            _btnStyleAlpha = MacaronUI.MakePillButton("A B C", MacaronUI.LavenderAccent, Colors.White, 8, new Thickness(8, 3, 8, 3), 11);
            _btnStyleAlpha.Margin = new Thickness(0, 0, 4, 0);
            _btnStyleAlpha.Click += (s, e) => SetQuickOptionStyle(false);

            _btnStyleNum = MacaronUI.MakePillButton("1 2 3", MacaronUI.LavenderBg, MacaronUI.InkDark, 8, new Thickness(8, 3, 8, 3), 11);
            _btnStyleNum.Margin = new Thickness(0, 0, 10, 0);
            _btnStyleNum.Click += (s, e) => SetQuickOptionStyle(true);

            optRow.Children.Add(_btnStyleAlpha);
            optRow.Children.Add(_btnStyleNum);

            _quickMultiCheck = new CheckBox
            {
                Content = "允許多選",
                Foreground = new SolidColorBrush(MacaronUI.InkDark),
                FontWeight = FontWeights.Bold,
                FontFamily = MacaronUI.MainFont,
                VerticalAlignment = VerticalAlignment.Center
            };
            _quickMultiCheck.Checked += (s, e) => EnforceSingleSelectIfNeeded();
            _quickMultiCheck.Unchecked += (s, e) => EnforceSingleSelectIfNeeded();
            optRow.Children.Add(_quickMultiCheck);
            _quickOptionsWrap.Children.Add(optRow);

            var correctBox = new Border
            {
                Background = new SolidColorBrush(MacaronUI.MintBg),
                BorderBrush = new SolidColorBrush(MacaronUI.MintBorder),
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(10),
                Padding = new Thickness(10, 7, 10, 7)
            };
            _quickCorrectPanel = new WrapPanel();
            correctBox.Child = _quickCorrectPanel;
            _quickOptionsWrap.Children.Add(correctBox);
            capPanel.Children.Add(_quickOptionsWrap);

            // Rating options
            _quickRatingWrap = new StackPanel { Margin = new Thickness(0, 0, 0, 8), Visibility = Visibility.Collapsed };
            _quickRatingWrap.Children.Add(MakeLabel("評分尺度"));
            _quickRatingCombo = new ComboBox { Height = 30, FontFamily = MacaronUI.MainFont };
            _quickRatingCombo.Items.Add(new ComboBoxItem { Content = "⭐ 1 – 5 顆星", Tag = 5 });
            _quickRatingCombo.Items.Add(new ComboBoxItem { Content = "🔢 1 – 10 分", Tag = 10 });
            _quickRatingCombo.SelectedIndex = 0;
            _quickRatingWrap.Children.Add(_quickRatingCombo);
            capPanel.Children.Add(_quickRatingWrap);

            var btnLaunchQuick = MacaronUI.MakePillButton("▶ 立即推送給全班作答", MacaronUI.MintAccent, Colors.White, 14, new Thickness(14, 10, 14, 10), 13.5);
            btnLaunchQuick.HorizontalAlignment = HorizontalAlignment.Stretch;
            btnLaunchQuick.Margin = new Thickness(0, 6, 0, 4);
            btnLaunchQuick.Click += async (s, e) => await HandleLaunchQuickAsync();
            capPanel.Children.Add(btnLaunchQuick);

            capScroll.Content = capPanel;
            tabs.Items.Add(new TabItem { Header = "📸 秒截出題", Content = capScroll });

            // ================= TAB 3: Lucky Draw & Fastest Buzzer =================
            var gamesPanel = new StackPanel { Margin = new Thickness(2) };

            // Lavender Lucky Draw card
            var drawCard = new Border
            {
                Background = new SolidColorBrush(Color.FromRgb(245, 243, 255)),
                BorderBrush = new SolidColorBrush(MacaronUI.LavenderBorder),
                BorderThickness = new Thickness(1.3),
                CornerRadius = new CornerRadius(16),
                Padding = new Thickness(14),
                Margin = new Thickness(0, 0, 0, 12)
            };
            var drawSp = new StackPanel();
            _onlineCountText = new TextBlock
            {
                Text = "🎲 幸運抽籤（在線學員：0 人）",
                Foreground = new SolidColorBrush(MacaronUI.InkDark),
                FontSize = 14,
                FontWeight = FontWeights.ExtraBold,
                FontFamily = MacaronUI.MainFont
            };
            drawSp.Children.Add(_onlineCountText);

            _excludeDrawnCheck = new CheckBox
            {
                Content = "排除本輪已抽過的同學",
                IsChecked = true,
                Foreground = new SolidColorBrush(MacaronUI.InkMuted),
                FontFamily = MacaronUI.MainFont,
                Margin = new Thickness(0, 7, 0, 10)
            };
            drawSp.Children.Add(_excludeDrawnCheck);

            var drawBtnRow = new WrapPanel();
            var btnDraw = MakeActionBtn("🎲 抽一位同學", MacaronUI.LavenderAccent, Colors.White);
            btnDraw.Click += async (s, e) => await HandleDrawWinnerAsync();
            _drawBonusBtn = MakeActionBtn("🏆 +10 分", MacaronUI.MintAccent, Colors.White);
            _drawBonusBtn.IsEnabled = false;
            _drawBonusBtn.Click += async (s, e) =>
            {
                if (_state != null && _state.activeDraw != null)
                {
                    await AwardBonusAsync(_state.activeDraw.winnerUid, 10, _state.activeDraw.winnerName);
                }
            };
            var btnClearDraw = MakeActionBtn("清除橫幅", Colors.White, MacaronUI.InkDark);
            btnClearDraw.Click += async (s, e) => await SimpleActionAsync("clear_draw", "已清除抽籤橫幅");
            drawBtnRow.Children.Add(btnDraw);
            drawBtnRow.Children.Add(_drawBonusBtn);
            drawBtnRow.Children.Add(btnClearDraw);
            drawSp.Children.Add(drawBtnRow);

            _drawResultText = new TextBlock
            {
                Text = "尚未抽籤（抽出後會直接在 PPT 上方彈出慶祝橫幅）",
                Foreground = new SolidColorBrush(MacaronUI.LavenderAccent),
                FontSize = 12,
                FontWeight = FontWeights.Bold,
                Margin = new Thickness(0, 8, 0, 0),
                TextWrapping = TextWrapping.Wrap,
                FontFamily = MacaronUI.MainFont
            };
            drawSp.Children.Add(_drawResultText);
            drawCard.Child = drawSp;
            gamesPanel.Children.Add(drawCard);

            // Peach-Rose Fastest Buzzer card
            var buzCard = new Border
            {
                Background = new SolidColorBrush(MacaronUI.RoseBg),
                BorderBrush = new SolidColorBrush(MacaronUI.RoseBorder),
                BorderThickness = new Thickness(1.3),
                CornerRadius = new CornerRadius(16),
                Padding = new Thickness(14)
            };
            var buzSp = new StackPanel();
            buzSp.Children.Add(new TextBlock
            {
                Text = "⚡ 全班即時搶答",
                Foreground = new SolidColorBrush(MacaronUI.InkDark),
                FontSize = 14,
                FontWeight = FontWeights.ExtraBold,
                Margin = new Thickness(0, 0, 0, 8),
                FontFamily = MacaronUI.MainFont
            });
            buzSp.Children.Add(MacaronUI.MakeRoundedInput(out _buzzerPromptBox, ""));

            var buzBtnRow = new WrapPanel();
            var btnStartBuz = MakeActionBtn("⚡ 開始搶答", MacaronUI.CoralAccent, Colors.White);
            btnStartBuz.Click += async (s, e) => await HandleStartBuzzerAsync();
            _buzzerBonusBtn = MakeActionBtn("🏆 +50 分", MacaronUI.MintAccent, Colors.White);
            _buzzerBonusBtn.IsEnabled = false;
            _buzzerBonusBtn.Click += async (s, e) =>
            {
                if (_state != null && _state.buzzer != null && !string.IsNullOrEmpty(_state.buzzer.winnerUid))
                {
                    await AwardBonusAsync(_state.buzzer.winnerUid, 50, _state.buzzer.winnerName);
                }
            };
            var btnStopBuz = MakeActionBtn("⏹ 結束搶答", Colors.White, MacaronUI.InkDark);
            btnStopBuz.Click += async (s, e) => await SimpleActionAsync("close_buzzer", "已關閉搶答");
            buzBtnRow.Children.Add(btnStartBuz);
            buzBtnRow.Children.Add(_buzzerBonusBtn);
            buzBtnRow.Children.Add(btnStopBuz);
            buzSp.Children.Add(buzBtnRow);

            _buzzerStatusText = new TextBlock
            {
                Text = "尚未開啟搶答（開啟後全班手機會立刻跳出搶答鈕）",
                Foreground = new SolidColorBrush(Color.FromRgb(190, 18, 60)),
                FontSize = 12,
                FontWeight = FontWeights.Bold,
                Margin = new Thickness(0, 8, 0, 0),
                TextWrapping = TextWrapping.Wrap,
                FontFamily = MacaronUI.MainFont
            };
            buzSp.Children.Add(_buzzerStatusText);
            buzCard.Child = buzSp;
            gamesPanel.Children.Add(buzCard);

            tabs.Items.Add(new TabItem { Header = "🎲 抽籤／搶答", Content = gamesPanel });

            // ================= TAB 4: Danmaku & Settings =================
            var dmRoot = new DockPanel { Margin = new Thickness(2) };
            var dmTop = new WrapPanel { Margin = new Thickness(0, 0, 0, 8) };
            var btnSizeS = MakeActionBtn("字小", MacaronUI.SkyBg, MacaronUI.InkDark);
            btnSizeS.Click += (s, e) => { _stage.BulletFontSize = 22; SetStatus("彈幕字體：小"); };
            var btnSizeM = MakeActionBtn("字中", MacaronUI.SkyBg, MacaronUI.InkDark);
            btnSizeM.Click += (s, e) => { _stage.BulletFontSize = 28; SetStatus("彈幕字體：中"); };
            var btnSizeL = MakeActionBtn("字大", MacaronUI.SkyBg, MacaronUI.InkDark);
            btnSizeL.Click += (s, e) => { _stage.BulletFontSize = 36; SetStatus("彈幕字體：大"); };
            var btnSwitch = MakeActionBtn("🔄 切換課堂", MacaronUI.LavenderAccent, Colors.White);
            btnSwitch.Click += (s, e) => { if (SwitchWallRequested != null) SwitchWallRequested(); };
            var btnExit = MakeActionBtn("✖ 結束", MacaronUI.CoralAccent, Colors.White);
            btnExit.Click += (s, e) => { if (ExitRequested != null) ExitRequested(); };
            dmTop.Children.Add(btnSizeS);
            dmTop.Children.Add(btnSizeM);
            dmTop.Children.Add(btnSizeL);
            dmTop.Children.Add(btnSwitch);
            dmTop.Children.Add(btnExit);
            DockPanel.SetDock(dmTop, Dock.Top);
            dmRoot.Children.Add(dmTop);

            _danmakuListPanel = new StackPanel();
            dmRoot.Children.Add(new ScrollViewer
            {
                VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
                Content = _danmakuListPanel
            });
            tabs.Items.Add(new TabItem { Header = "💬 彈幕＆設定", Content = dmRoot });

            root.Children.Add(tabs);
            outer.Child = root;
            Content = outer;

            RebuildCorrectCheckboxes();
            RefreshQuickTypeUI();

            SourceInitialized += (s, e) => NativeWin32.MakeToolTopmost(this);
        }

        private void SetQuickOptionStyle(bool useNumbers)
        {
            _quickUseNumbers = useNumbers;
            _btnStyleAlpha.Background = new SolidColorBrush(useNumbers ? MacaronUI.LavenderBg : MacaronUI.LavenderAccent);
            _btnStyleAlpha.Foreground = new SolidColorBrush(useNumbers ? MacaronUI.InkDark : Colors.White);
            _btnStyleNum.Background = new SolidColorBrush(useNumbers ? MacaronUI.LavenderAccent : MacaronUI.LavenderBg);
            _btnStyleNum.Foreground = new SolidColorBrush(useNumbers ? Colors.White : MacaronUI.InkDark);
            RebuildCorrectCheckboxes();
        }

        private string OptionLabelAt(int idx)
        {
            return _quickUseNumbers ? (idx + 1).ToString() : ((char)('A' + idx)).ToString();
        }

        private void EnforceSingleSelectIfNeeded()
        {
            if (_quickMultiCheck.IsChecked == true) return;
            _updatingCheckboxes = true;
            try
            {
                bool keptOne = false;
                foreach (var cb in _correctCheckboxes)
                {
                    if (cb.IsChecked == true)
                    {
                        if (!keptOne)
                        {
                            keptOne = true;
                        }
                        else
                        {
                            cb.IsChecked = false;
                        }
                    }
                }
            }
            finally
            {
                _updatingCheckboxes = false;
            }
        }

        public void ToggleBullets()
        {
            BulletsEnabled = !BulletsEnabled;
            _btnBullets.Content = BulletsEnabled ? "💬 開" : "💬 關";
            _btnBullets.Background = new SolidColorBrush(BulletsEnabled ? MacaronUI.MintAccent : Color.FromRgb(148, 163, 184));
            SetStatus(BulletsEnabled ? "已開啟 PPT 透明飄浮彈幕" : "已暫停飄浮彈幕");
        }

        private void SetStatus(string msg)
        {
            _statusToast.Text = msg;
        }

        private void TryPastePairingFromClipboard()
        {
            try
            {
                string clip = Clipboard.ContainsText() ? (Clipboard.GetText() ?? "").Trim() : "";
                if (!clip.StartsWith("WP1:"))
                {
                    SetStatus("⚠️ 剪貼簿內沒有連線碼，已開啟手動貼上視窗...");
                    if (SwitchWallRequested != null) SwitchWallRequested();
                    return;
                }
                byte[] bytes = Convert.FromBase64String(clip.Substring(4).Trim());
                string jsonStr = Encoding.UTF8.GetString(bytes);
                var ser = new JavaScriptSerializer();
                var parsed = ser.Deserialize<SavedSession>(jsonStr);
                if (parsed == null || string.IsNullOrWhiteSpace(parsed.refreshToken) || string.IsNullOrWhiteSpace(parsed.apiKey))
                {
                    SetStatus("⚠️ 連線碼缺少講師授權，請確認網頁版已登入講師帳號後再複製！");
                    return;
                }
                if (!string.IsNullOrWhiteSpace(parsed.origin))
                {
                    if (!AppHelpers.IsAllowedOrigin(parsed.origin))
                    {
                        SetStatus("⚠️ 連線碼中的伺服器網址不安全（僅允許 HTTPS 或本機 localhost）");
                        return;
                    }
                    _api.Origin = parsed.origin.Trim();
                }
                if (!string.IsNullOrWhiteSpace(parsed.wallId))
                {
                    if (!AppHelpers.IsValidWallId(parsed.wallId))
                    {
                        SetStatus("⚠️ 連線碼中的課堂代碼格式不正確");
                        return;
                    }
                    _api.WallId = parsed.wallId.Trim();
                }
                _api.ApiKey = parsed.apiKey.Trim();
                _api.RefreshToken = parsed.refreshToken.Trim();
                _api.ResetAuthCache();

                AppHelpers.SaveSession(new SavedSession
                {
                    origin = _api.Origin,
                    wallId = _api.WallId,
                    apiKey = _api.ApiKey,
                    refreshToken = _api.RefreshToken
                });

                try { Clipboard.Clear(); } catch { }

                _authBanner.Visibility = Visibility.Collapsed;
                SetStatus("✅ 講師授權成功（已加密保存並清除剪貼簿）！正在載入題庫與課堂資料...");
                if (ForceRefreshRequested != null) ForceRefreshRequested();
            }
            catch (Exception ex)
            {
                SetStatus("❌ 連線碼解析失敗：" + ex.Message);
            }
        }

        public void ApplyState(StudioStateDto state)
        {
            _state = state;
            if (state == null) return;

            _authBanner.Visibility = _api.HasInstructorAuth ? Visibility.Collapsed : Visibility.Visible;
            _headerTitle.Text = string.IsNullOrWhiteSpace(state.title) ? "WallPlus 主控台" : state.title;
            _headerSub.Text = "代碼：" + state.wallId + " · " + state.participantCount + " 人在線" + (state.authenticated ? " · ✅ 講師已授權" : " · 未配對");
            _onlineCountText.Text = "🎲 幸運抽籤（在線學員：" + state.participantCount + " 人）";

            if (state.activeActivity != null && state.activeActivity.status != "closed")
            {
                string st = state.activeActivity.status == "revealed" ? "👁️ 已揭曉" : "🟢 作答中";
                _activeBarText.Text = st + "：" + state.activeActivity.title + "（已作答 " + state.activeActivity.responseCount + "/" + Math.Max(state.participantCount, state.activeActivity.responseCount) + "）";
                _activeBar.Visibility = Visibility.Visible;
            }
            else
            {
                _activeBar.Visibility = Visibility.Collapsed;
            }

            if (state.activeDraw != null && !string.IsNullOrWhiteSpace(state.activeDraw.winnerName))
            {
                _drawResultText.Text = "🎉 第 " + state.activeDraw.round + " 輪中獎：" + state.activeDraw.winnerName;
                _drawBonusBtn.IsEnabled = true;
            }
            else
            {
                _drawResultText.Text = "尚未抽籤（抽出後會直接在 PPT 上方彈出慶祝橫幅）";
                _drawBonusBtn.IsEnabled = false;
            }

            if (state.buzzer != null && state.buzzer.status == "open")
            {
                _buzzerStatusText.Text = "🔴 搶答開放中！等待學員按下搶答鈕...";
                _buzzerBonusBtn.IsEnabled = false;
            }
            else if (state.buzzer != null && state.buzzer.status == "claimed")
            {
                _buzzerStatusText.Text = "🎉 搶答成功：" + state.buzzer.winnerName + "（" + (state.buzzer.elapsedMs / 1000.0).ToString("0.00") + " 秒）";
                _buzzerBonusBtn.IsEnabled = true;
            }
            else
            {
                _buzzerStatusText.Text = "尚未開啟搶答（開啟後全班手機會立刻跳出搶答鈕）";
                _buzzerBonusBtn.IsEnabled = false;
            }

            // Question Bank list (Macaron pastel cards! Preserve existing list if poll skipped bank)
            if (state.questionBank != null)
            {
                _bankListPanel.Children.Clear();
                var bank = state.questionBank;
                _bankEmptyHint.Visibility = bank.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
                Color[] cardAccents = new[]
                {
                    MacaronUI.LavenderBorder,
                    MacaronUI.RoseBorder,
                    MacaronUI.SkyBorder,
                    MacaronUI.MintBorder,
                    MacaronUI.ButterBorder
                };
                for (int i = 0; i < bank.Count; i++)
                {
                    var item = bank[i];
                    var card = new Border
                    {
                        Background = Brushes.White,
                        BorderBrush = new SolidColorBrush(cardAccents[i % cardAccents.Length]),
                        BorderThickness = new Thickness(1.3),
                        CornerRadius = new CornerRadius(14),
                        Padding = new Thickness(12, 9, 10, 9),
                        Margin = new Thickness(0, 0, 0, 8)
                    };
                    var dock = new DockPanel();
                    var launchBtn = MacaronUI.MakePillButton("▶ 派題", MacaronUI.LavenderAccent, Colors.White, 10, new Thickness(12, 6, 12, 6), 12);
                    launchBtn.Margin = new Thickness(8, 0, 0, 0);
                    launchBtn.VerticalAlignment = VerticalAlignment.Center;
                    var capturedId = item.id;
                    var capturedTitle = item.title;
                    launchBtn.Click += async (s, e) => await HandleLaunchBankAsync(capturedId, capturedTitle);
                    DockPanel.SetDock(launchBtn, Dock.Right);
                    dock.Children.Add(launchBtn);

                    var info = new StackPanel();
                    string sub = "#" + (i + 1) + " · " + AppHelpers.TypeLabel(item.type);
                    if (item.type == "choice" || item.type == "poll")
                    {
                        sub += item.allowMultiple ? "（複選）" : "（單選）";
                    }
                    else if (item.type == "drag_drop" && item.zoneCount > 0)
                    {
                        sub += "（" + item.zoneCount + " 格）";
                    }
                    if (item.launchedCount > 0)
                    {
                        sub += " · 已派 " + item.launchedCount + " 次";
                    }
                    info.Children.Add(new TextBlock
                    {
                        Text = sub,
                        Foreground = new SolidColorBrush(MacaronUI.LavenderAccent),
                        FontSize = 10.5,
                        FontWeight = FontWeights.Bold,
                        FontFamily = MacaronUI.MainFont
                    });
                    info.Children.Add(new TextBlock
                    {
                        Text = string.IsNullOrWhiteSpace(item.title) ? AppHelpers.TypeLabel(item.type) : item.title,
                        Foreground = new SolidColorBrush(MacaronUI.InkDark),
                        FontSize = 13.5,
                        FontWeight = FontWeights.Bold,
                        TextTrimming = TextTrimming.CharacterEllipsis,
                        Margin = new Thickness(0, 2, 0, 0),
                        FontFamily = MacaronUI.MainFont
                    });
                    dock.Children.Add(info);
                    card.Child = dock;
                    _bankListPanel.Children.Add(card);
                }
            }

            // Recent Danmaku list
            _danmakuListPanel.Children.Clear();
            var dms = state.danmaku ?? new List<DanmakuItem>();
            foreach (var dm in dms.Take(15))
            {
                var row = new Border
                {
                    Background = dm.pinned ? new SolidColorBrush(MacaronUI.ButterBg) : Brushes.White,
                    BorderBrush = new SolidColorBrush(dm.pinned ? MacaronUI.ButterBorder : MacaronUI.LavenderBg),
                    BorderThickness = new Thickness(1),
                    CornerRadius = new CornerRadius(10),
                    Padding = new Thickness(10, 7, 10, 7),
                    Margin = new Thickness(0, 0, 0, 6)
                };
                row.Child = new TextBlock
                {
                    Text = (dm.pinned ? "📌 " : "") + dm.author + "：" + dm.text,
                    Foreground = new SolidColorBrush(MacaronUI.InkDark),
                    FontSize = 12,
                    TextWrapping = TextWrapping.Wrap,
                    FontFamily = MacaronUI.MainFont
                };
                _danmakuListPanel.Children.Add(row);
            }
        }

        private string SelectedQuickType()
        {
            var ci = _quickTypeCombo.SelectedItem as ComboBoxItem;
            return ci != null ? Convert.ToString(ci.Tag) : "poll";
        }

        private void RefreshQuickTypeUI()
        {
            string t = SelectedQuickType();
            bool isPollOrChoice = (t == "poll" || t == "choice");
            _quickOptionsWrap.Visibility = isPollOrChoice ? Visibility.Visible : Visibility.Collapsed;
            if (_quickCorrectPanel.Parent is Border)
            {
                ((Border)_quickCorrectPanel.Parent).Visibility = (t == "choice") ? Visibility.Visible : Visibility.Collapsed;
            }
            _quickRatingWrap.Visibility = (t == "rating") ? Visibility.Visible : Visibility.Collapsed;
        }

        private void RebuildCorrectCheckboxes()
        {
            var prevCheckedIndices = new HashSet<int>();
            for (int i = 0; i < _correctCheckboxes.Count; i++)
            {
                if (_correctCheckboxes[i].IsChecked == true) prevCheckedIndices.Add(i);
            }

            _quickCorrectPanel.Children.Clear();
            _correctCheckboxes.Clear();
            int count = _quickOptCountCombo.SelectedItem is int ? (int)_quickOptCountCombo.SelectedItem : 4;
            _quickCorrectPanel.Children.Add(new TextBlock
            {
                Text = "正解：",
                Foreground = new SolidColorBrush(MacaronUI.MintInk),
                FontSize = 12,
                FontWeight = FontWeights.ExtraBold,
                VerticalAlignment = VerticalAlignment.Center,
                Margin = new Thickness(0, 0, 8, 0),
                FontFamily = MacaronUI.MainFont
            });
            bool anyRestored = false;
            for (int i = 0; i < count; i++)
            {
                string label = OptionLabelAt(i);
                bool shouldCheck = prevCheckedIndices.Contains(i) && (_quickMultiCheck.IsChecked == true || !anyRestored);
                if (shouldCheck) anyRestored = true;
                var cb = new CheckBox
                {
                    Content = label,
                    Tag = label,
                    IsChecked = shouldCheck,
                    Foreground = new SolidColorBrush(MacaronUI.InkDark),
                    FontWeight = FontWeights.Bold,
                    FontFamily = MacaronUI.MainFont,
                    Margin = new Thickness(0, 0, 12, 0),
                    Cursor = Cursors.Hand
                };
                var thisCb = cb;
                cb.Checked += (s, e) =>
                {
                    if (_updatingCheckboxes) return;
                    if (_quickMultiCheck.IsChecked != true)
                    {
                        _updatingCheckboxes = true;
                        try
                        {
                            foreach (var other in _correctCheckboxes)
                            {
                                if (other != thisCb) other.IsChecked = false;
                            }
                        }
                        finally
                        {
                            _updatingCheckboxes = false;
                        }
                    }
                };
                _correctCheckboxes.Add(cb);
                _quickCorrectPanel.Children.Add(cb);
            }
            if (!anyRestored && _correctCheckboxes.Count > 0)
            {
                _updatingCheckboxes = true;
                _correctCheckboxes[0].IsChecked = true;
                _updatingCheckboxes = false;
            }
        }

        private async Task CaptureFullScreenAsync()
        {
            try
            {
                Visibility = Visibility.Hidden;
                await Task.Delay(160);
                using (var bmp = AppHelpers.CapturePrimaryScreen())
                {
                    _capturedJpg = AppHelpers.BitmapToJpegBytes(bmp, 1600);
                }
                _capturePreview.Source = AppHelpers.BytesToBitmapImage(_capturedJpg);
                _captureHint.Visibility = Visibility.Collapsed;
                SetStatus("✅ 已擷取全螢幕 PPT 畫面！");
            }
            catch (Exception ex)
            {
                SetStatus("截圖失敗：" + ex.Message);
            }
            finally
            {
                Visibility = Visibility.Visible;
                NativeWin32.AssertTopmost(this);
            }
        }

        private async Task CaptureRegionAsync()
        {
            try
            {
                Visibility = Visibility.Hidden;
                await Task.Delay(160);
                using (var fullBmp = AppHelpers.CapturePrimaryScreen())
                {
                    var snip = new RegionSnipWindow(fullBmp);
                    bool? ok = snip.ShowDialog();
                    if (ok == true && snip.CroppedResult != null)
                    {
                        using (snip.CroppedResult)
                        {
                            _capturedJpg = AppHelpers.BitmapToJpegBytes(snip.CroppedResult, 1600);
                        }
                        _capturePreview.Source = AppHelpers.BytesToBitmapImage(_capturedJpg);
                        _captureHint.Visibility = Visibility.Collapsed;
                        SetStatus("✅ 已框選擷取 PPT 題目區域！");
                    }
                }
            }
            catch (Exception ex)
            {
                SetStatus("框選截圖失敗：" + ex.Message);
            }
            finally
            {
                Visibility = Visibility.Visible;
                NativeWin32.AssertTopmost(this);
            }
        }

        private void ClearCapture()
        {
            _capturedJpg = null;
            _capturePreview.Source = null;
            _captureHint.Visibility = Visibility.Visible;
            SetStatus("已清除截圖");
        }

        private async Task HandleLaunchBankAsync(string bankItemId, string title)
        {
            try
            {
                SetStatus("正在推送「" + title + "」給全班...");
                await _api.PostActionAsync(new Dictionary<string, object>
                {
                    { "action", "launch_bank" },
                    { "bankItemId", bankItemId }
                });
                SetStatus("✅ 已推送「" + title + "」到全班手機！");
            }
            catch (Exception ex)
            {
                SetStatus("❌ 派題失敗：" + ex.Message);
            }
        }

        private async Task HandleLaunchQuickAsync()
        {
            try
            {
                string type = SelectedQuickType();
                if (type == "hotspot" && _capturedJpg == null)
                {
                    SetStatus("⚠️ 「圖上點選」請先按上方截圖按鈕擷取 PPT 畫面！");
                    return;
                }

                string screenshotUrl = null;
                if (_capturedJpg != null)
                {
                    SetStatus("正在上傳截圖並派題...");
                    screenshotUrl = await _api.UploadScreenshotAsync(_capturedJpg);
                }
                else
                {
                    SetStatus("正在派題給全班...");
                }

                var payload = new Dictionary<string, object>
                {
                    { "action", "launch_quick" },
                    { "type", type },
                    { "title", string.IsNullOrWhiteSpace(_quickTitleBox.Text) ? AppHelpers.TypeLabel(type) : _quickTitleBox.Text.Trim() }
                };
                if (!string.IsNullOrEmpty(screenshotUrl)) payload["screenshotUrl"] = screenshotUrl;

                if (type == "poll" || type == "choice")
                {
                    int count = _quickOptCountCombo.SelectedItem is int ? (int)_quickOptCountCombo.SelectedItem : 4;
                    var opts = new List<string>();
                    for (int i = 0; i < count; i++) opts.Add(OptionLabelAt(i));
                    bool allowMulti = _quickMultiCheck.IsChecked == true;
                    payload["options"] = opts;
                    payload["allowMultiple"] = allowMulti;
                    if (type == "choice")
                    {
                        var cor = _correctCheckboxes.Where(c => c.IsChecked == true).Select(c => Convert.ToString(c.Tag)).ToList();
                        if (!allowMulti && cor.Count > 1) cor = cor.Take(1).ToList();
                        if (cor.Count == 0)
                        {
                            SetStatus("⚠️ 選擇題請至少勾選一個正確答案！");
                            return;
                        }
                        payload["correctOptions"] = cor;
                    }
                }
                else if (type == "rating")
                {
                    var ri = _quickRatingCombo.SelectedItem as ComboBoxItem;
                    payload["ratingMax"] = ri != null ? Convert.ToInt32(ri.Tag) : 5;
                }

                await _api.PostActionAsync(payload);
                _quickTitleBox.Text = "";
                SetStatus("✅ 已成功派題給全班！");
            }
            catch (Exception ex)
            {
                SetStatus("❌ 派題失敗：" + ex.Message);
            }
        }

        private async Task HandleRevealOrCloseAsync(string action)
        {
            if (_state == null || _state.activeActivity == null) return;
            try
            {
                SetStatus(action == "reveal_activity" ? "正在揭曉結果..." : "正在結束作答...");
                await _api.PostActionAsync(new Dictionary<string, object>
                {
                    { "action", action },
                    { "activityId", _state.activeActivity.id }
                });
                SetStatus(action == "reveal_activity" ? "✅ 已揭曉結果給全班！" : "⏹️ 已結束本題作答");
            }
            catch (Exception ex)
            {
                SetStatus("❌ 操作失敗：" + ex.Message);
            }
        }

        private async Task HandleDrawWinnerAsync()
        {
            try
            {
                SetStatus("🎲 抽籤中...");
                int nextRound = _drawRound + 1;
                var payload = new Dictionary<string, object>
                {
                    { "action", "draw_winner" },
                    { "round", nextRound },
                    { "excludeUids", _excludeDrawnCheck.IsChecked == true ? _drawnUids.ToList() : new List<string>() }
                };
                var res = await _api.PostActionAsync(payload);
                _drawRound = nextRound;
                if (res != null && res.ContainsKey("activeDraw"))
                {
                    var drawObj = res["activeDraw"] as Dictionary<string, object>;
                    if (drawObj != null && drawObj.ContainsKey("winnerUid"))
                    {
                        _drawnUids.Add(Convert.ToString(drawObj["winnerUid"]));
                        SetStatus("🎉 抽出：" + Convert.ToString(drawObj["winnerName"]));
                    }
                }
            }
            catch (Exception ex)
            {
                SetStatus("❌ 抽籤失敗：" + ex.Message);
            }
        }

        private async Task HandleStartBuzzerAsync()
        {
            try
            {
                SetStatus("⚡ 開啟全班搶答中...");
                await _api.PostActionAsync(new Dictionary<string, object>
                {
                    { "action", "start_buzzer" },
                    { "prompt", _buzzerPromptBox.Text.Trim() }
                });
                SetStatus("⚡ 搶答已開放！等待第一位學員搶答...");
            }
            catch (Exception ex)
            {
                SetStatus("❌ 搶答開啟失敗：" + ex.Message);
            }
        }

        private async Task AwardBonusAsync(string uid, int delta, string name)
        {
            try
            {
                await _api.PostActionAsync(new Dictionary<string, object>
                {
                    { "action", "award_bonus" },
                    { "uid", uid },
                    { "deltaPoints", delta }
                });
                SetStatus("🏆 已幫「" + name + "」加分 +" + delta + "！");
            }
            catch (Exception ex)
            {
                SetStatus("❌ 加分失敗：" + ex.Message);
            }
        }

        private async Task SimpleActionAsync(string action, string okMsg)
        {
            try
            {
                await _api.PostActionAsync(new Dictionary<string, object> { { "action", action } });
                SetStatus("✅ " + okMsg);
            }
            catch (Exception ex)
            {
                SetStatus("❌ 操作失敗：" + ex.Message);
            }
        }

        private static Button MakeActionBtn(string text, Color bg, Color fg)
        {
            var b = MacaronUI.MakePillButton(text, bg, fg, 11, new Thickness(12, 6, 12, 6), 12);
            b.Margin = new Thickness(0, 0, 6, 6);
            return b;
        }

        private static TextBlock MakeLabel(string text)
        {
            return new TextBlock
            {
                Text = text,
                Foreground = new SolidColorBrush(MacaronUI.InkDark),
                FontSize = 11.5,
                FontWeight = FontWeights.Bold,
                Margin = new Thickness(0, 2, 0, 4),
                FontFamily = MacaronUI.MainFont
            };
        }
    }

    // =========================================================================
    // 6. Macaron Launcher Window
    // =========================================================================

    public class LauncherWindow : Window
    {
        private readonly TextBox _inputBox;
        private readonly SavedSession _saved;
        public SavedSession ResultSession { get; private set; }

        public LauncherWindow()
        {
            _saved = AppHelpers.LoadSession();

            Title = "WallPlus 主控台";
            Width = 470;
            Height = 320;
            WindowStartupLocation = WindowStartupLocation.CenterScreen;
            ResizeMode = ResizeMode.NoResize;
            Background = new SolidColorBrush(MacaronUI.CreamBg);

            var sp = new StackPanel { Margin = new Thickness(24, 20, 24, 20) };
            sp.Children.Add(new TextBlock
            {
                Text = "🍬 WallPlus 主控台",
                Foreground = new SolidColorBrush(MacaronUI.InkDark),
                FontSize = 21,
                FontWeight = FontWeights.Black,
                FontFamily = MacaronUI.MainFont
            });
            sp.Children.Add(new TextBlock
            {
                Text = "平時只顯示一顆極簡 W+ 懸浮球，快點兩下展開：題庫派題、秒截出題、透明彈幕、抽籤、搶答一站搞定！",
                Foreground = new SolidColorBrush(MacaronUI.InkMuted),
                FontSize = 12,
                LineHeight = 19,
                TextWrapping = TextWrapping.Wrap,
                Margin = new Thickness(0, 6, 0, 14),
                FontFamily = MacaronUI.MainFont
            });

            sp.Children.Add(new TextBlock
            {
                Text = "貼上「桌面小幫手連線碼（WP1:...）」或輸入 6 碼課堂代碼：",
                Foreground = new SolidColorBrush(MacaronUI.InkDark),
                FontSize = 12,
                FontWeight = FontWeights.Bold,
                Margin = new Thickness(0, 0, 0, 6),
                FontFamily = MacaronUI.MainFont
            });

            var inputDock = new DockPanel { Margin = new Thickness(0, 0, 0, 2) };
            var pasteBtn = MacaronUI.MakePillButton("📋 貼上", MacaronUI.LavenderBg, MacaronUI.LavenderAccent, 10, new Thickness(12, 7, 12, 7), 12);
            pasteBtn.Margin = new Thickness(8, 0, 0, 8);
            pasteBtn.Click += (s, e) =>
            {
                try
                {
                    if (Clipboard.ContainsText()) _inputBox.Text = (Clipboard.GetText() ?? "").Trim();
                }
                catch { }
            };
            DockPanel.SetDock(pasteBtn, Dock.Right);
            inputDock.Children.Add(pasteBtn);
            inputDock.Children.Add(MacaronUI.MakeRoundedInput(out _inputBox, _saved.wallId ?? ""));
            sp.Children.Add(inputDock);

            bool hasSavedAuth = !string.IsNullOrWhiteSpace(_saved.refreshToken) && !string.IsNullOrWhiteSpace(_saved.apiKey);
            var authCard = new Border
            {
                Background = new SolidColorBrush(hasSavedAuth ? MacaronUI.MintBg : MacaronUI.ButterBg),
                BorderBrush = new SolidColorBrush(hasSavedAuth ? MacaronUI.MintBorder : MacaronUI.ButterBorder),
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(10),
                Padding = new Thickness(10, 7, 10, 7),
                Margin = new Thickness(0, 2, 0, 14),
                Child = new TextBlock
                {
                    Text = hasSavedAuth
                        ? "✅ 已記住講師授權！直接輸入新課堂代碼即可使用全部功能。"
                        : "💡 首次使用：在網頁點「題庫／出題 → 複製桌面小幫手連線碼」按上方「📋 貼上」（只需一次）。",
                    Foreground = new SolidColorBrush(hasSavedAuth ? MacaronUI.MintInk : MacaronUI.ButterInk),
                    FontSize = 11,
                    FontWeight = FontWeights.SemiBold,
                    TextWrapping = TextWrapping.Wrap,
                    FontFamily = MacaronUI.MainFont
                }
            };
            sp.Children.Add(authCard);

            var btn = MacaronUI.MakePillButton("🚀 啟動極簡 W+ 懸浮球", MacaronUI.LavenderAccent, Colors.White, 14, new Thickness(16, 11, 16, 11), 14);
            btn.HorizontalAlignment = HorizontalAlignment.Stretch;
            btn.Click += (s, e) => Submit();
            sp.Children.Add(btn);

            Content = sp;
            KeyDown += (s, e) => { if (e.Key == Key.Enter) Submit(); };
        }

        private void Submit()
        {
            string raw = (_inputBox.Text ?? "").Trim();
            if (string.IsNullOrWhiteSpace(raw))
            {
                MessageBox.Show("請貼上「桌面小幫手連線碼」或輸入課堂代碼！", "WallPlus 主控台", MessageBoxButton.OK, MessageBoxImage.Warning);
                return;
            }

            var next = new SavedSession
            {
                origin = string.IsNullOrWhiteSpace(_saved.origin) ? "https://wallplus.vercel.app" : _saved.origin,
                wallId = _saved.wallId,
                apiKey = _saved.apiKey,
                refreshToken = _saved.refreshToken
            };

            if (raw.StartsWith("WP1:"))
            {
                try
                {
                    byte[] bytes = Convert.FromBase64String(raw.Substring(4).Trim());
                    string jsonStr = Encoding.UTF8.GetString(bytes);
                    var ser = new JavaScriptSerializer();
                    var parsed = ser.Deserialize<SavedSession>(jsonStr);
                    if (parsed != null && !string.IsNullOrWhiteSpace(parsed.wallId))
                    {
                        if (!string.IsNullOrWhiteSpace(parsed.origin))
                        {
                            if (!AppHelpers.IsAllowedOrigin(parsed.origin))
                            {
                                MessageBox.Show("連線碼中的伺服器網址不安全（僅允許 HTTPS 或本機 localhost）！", "WallPlus 主控台", MessageBoxButton.OK, MessageBoxImage.Error);
                                return;
                            }
                            next.origin = parsed.origin.Trim();
                        }
                        if (!AppHelpers.IsValidWallId(parsed.wallId))
                        {
                            MessageBox.Show("連線碼中的課堂代碼格式不正確！", "WallPlus 主控台", MessageBoxButton.OK, MessageBoxImage.Error);
                            return;
                        }
                        next.wallId = parsed.wallId.Trim();
                        if (!string.IsNullOrWhiteSpace(parsed.apiKey)) next.apiKey = parsed.apiKey.Trim();
                        if (!string.IsNullOrWhiteSpace(parsed.refreshToken)) next.refreshToken = parsed.refreshToken.Trim();
                        try { Clipboard.Clear(); } catch { }
                    }
                    else
                    {
                        MessageBox.Show("連線碼格式不正確，請重新從網頁版複製！", "WallPlus 主控台", MessageBoxButton.OK, MessageBoxImage.Error);
                        return;
                    }
                }
                catch
                {
                    MessageBox.Show("無法解析連線碼，請確認已完整複製！", "WallPlus 主控台", MessageBoxButton.OK, MessageBoxImage.Error);
                    return;
                }
            }
            else
            {
                var m = Regex.Match(raw, @"/(?:wall|w)/([a-zA-Z0-9_-]{3,80})");
                if (m.Success)
                {
                    next.wallId = m.Groups[1].Value;
                    try
                    {
                        var uri = new Uri(raw);
                        string candidateOrigin = uri.Scheme + "://" + uri.Authority;
                        if (!AppHelpers.IsAllowedOrigin(candidateOrigin))
                        {
                            MessageBox.Show("網址協定不安全（僅允許 HTTPS 或本機 localhost）！", "WallPlus 主控台", MessageBoxButton.OK, MessageBoxImage.Error);
                            return;
                        }
                        if (!string.Equals(candidateOrigin.TrimEnd('/'), (next.origin ?? "").TrimEnd('/'), StringComparison.OrdinalIgnoreCase))
                        {
                            // Never forward saved Firebase refreshToken/apiKey to a different origin!
                            next.apiKey = "";
                            next.refreshToken = "";
                        }
                        next.origin = candidateOrigin;
                    }
                    catch { }
                }
                else
                {
                    string normalized = AppHelpers.NormalizeWallCode(raw);
                    if (!AppHelpers.IsValidWallId(normalized))
                    {
                        MessageBox.Show("課堂代碼格式不正確（僅限 3～80 碼英數、底線與連字號）！", "WallPlus 主控台", MessageBoxButton.OK, MessageBoxImage.Error);
                        return;
                    }
                    next.wallId = normalized;
                }
            }

            AppHelpers.SaveSession(next);
            ResultSession = next;
            DialogResult = true;
            Close();
        }
    }

    // =========================================================================
    // Main Application Entry & Polling Coordinator
    // =========================================================================

    public static class Program
    {
        [STAThread]
        public static void Main()
        {
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
            var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
            RunSession(app);
            app.Run();
        }

        private static void RunSession(Application app)
        {
            var launcher = new LauncherWindow();
            if (launcher.ShowDialog() != true || launcher.ResultSession == null)
            {
                app.Shutdown();
                return;
            }

            var session = launcher.ResultSession;
            var api = new WallplusApiClient
            {
                Origin = session.origin,
                WallId = session.wallId,
                ApiKey = session.apiKey,
                RefreshToken = session.refreshToken
            };

            var stage = new DanmakuStageWindow();
            var ball = new FloatingIconBallWindow();
            var studio = new ControlStudioWindow(api, stage);
            StudioStateDto latestState = null;

            var seenDanmaku = new HashSet<string>();
            var openQrWindows = new List<QrPopupWindow>();
            bool firstPoll = true;
            bool polling = false;
            bool disposed = false;
            int pollTickCount = 0;

            var pollTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(2500) };
            var topmostTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(2) };

            Action cleanup = () =>
            {
                disposed = true;
                pollTimer.Stop();
                topmostTimer.Stop();
                foreach (var qw in openQrWindows.ToList())
                {
                    try { qw.Close(); } catch { }
                }
                openQrWindows.Clear();
                try { studio.Close(); } catch { }
                try { ball.Close(); } catch { }
                try { stage.Close(); } catch { }
            };

            Action toggleExpand = () =>
            {
                if (disposed) return;
                if (studio.IsVisible)
                {
                    studio.Hide();
                }
                else
                {
                    studio.Show();
                    studio.Activate();
                    NativeWin32.AssertTopmost(studio);
                }
            };

            Action showQr = () =>
            {
                if (disposed) return;
                string title = latestState != null ? latestState.title : "";
                string joinUrl = latestState != null ? latestState.joinUrl : null;
                var qr = new QrPopupWindow(api.Origin, api.WallId, title, joinUrl);
                qr.Closed += (s, e) => openQrWindows.Remove(qr);
                openQrWindows.Add(qr);
                qr.Show();
            };

            ball.ExpandRequested += toggleExpand;
            ball.ToggleBulletsRequested += () => studio.ToggleBullets();
            ball.ShowQrRequested += showQr;
            ball.SwitchWallRequested += () => { cleanup(); RunSession(app); };
            ball.ExitRequested += () => { cleanup(); app.Shutdown(); };

            studio.CollapseRequested += () => studio.Hide();
            studio.ShowQrRequested += showQr;
            studio.SwitchWallRequested += () => { cleanup(); RunSession(app); };
            studio.ExitRequested += () => { cleanup(); app.Shutdown(); };

            Action<bool> doPoll = async (forceBank) =>
            {
                if (polling || disposed) return;
                polling = true;
                try
                {
                    bool includeBank = forceBank || firstPoll || (pollTickCount % 12 == 0);
                    pollTickCount++;
                    var state = await api.FetchStudioStateAsync(includeBank);
                    if (disposed) return;
                    if (state != null)
                    {
                        latestState = state;
                        studio.ApplyState(state);
                        ball.UpdateBadge(state.activeActivity, state.buzzer);

                        var dms = state.danmaku ?? new List<DanmakuItem>();
                        var pinned = dms.Where(d => d.pinned).ToList();
                        stage.UpdateTopBanners(pinned, state.buzzer, state.activeDraw);

                        if (firstPoll)
                        {
                            foreach (var d in dms) seenDanmaku.Add(d.id);
                            firstPoll = false;
                        }
                        else
                        {
                            foreach (var d in dms.OrderBy(x => x.createdAt))
                            {
                                if (seenDanmaku.Add(d.id) && studio.BulletsEnabled)
                                {
                                    stage.SpawnBullet(d);
                                }
                            }
                        }
                    }
                }
                catch { }
                finally
                {
                    polling = false;
                }
            };

            studio.ForceRefreshRequested += () => doPoll(true);
            pollTimer.Tick += (s, e) => doPoll(false);

            topmostTimer.Tick += (s, e) =>
            {
                NativeWin32.AssertTopmost(stage);
                NativeWin32.AssertTopmost(ball);
                if (studio.IsVisible) NativeWin32.AssertTopmost(studio);
            };

            stage.Show();
            ball.Show();
            pollTimer.Start();
            topmostTimer.Start();
            doPoll(true);
        }
    }
}
