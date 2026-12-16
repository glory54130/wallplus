using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Runtime.InteropServices;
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
using System.Windows.Threading;
using WinForms = System.Windows.Forms;
using Drawing = System.Drawing;

namespace WallplusOverlay
{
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

    public class OverlayFeed
    {
        public string wallId { get; set; }
        public string title { get; set; }
        public string joinUrl { get; set; }
        public List<DanmakuItem> danmaku { get; set; }
    }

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
        public const uint SWP_SHOWWINDOW = 0x0040;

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

        public static void MakeNonActivatingTopmost(Window window)
        {
            var hwnd = new WindowInteropHelper(window).Handle;
            if (hwnd == IntPtr.Zero) return;
            int ex = GetWindowLong(hwnd, GWL_EXSTYLE);
            SetWindowLong(hwnd, GWL_EXSTYLE, ex | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE);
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

    public class DanmakuStageWindow : Window
    {
        private readonly Canvas _bulletCanvas;
        private readonly StackPanel _pinnedPanel;
        private int _laneCursor = 0;
        private const int LaneCount = 7;

        public DanmakuStageWindow()
        {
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

            _pinnedPanel = new StackPanel
            {
                HorizontalAlignment = HorizontalAlignment.Center,
                VerticalAlignment = VerticalAlignment.Top,
                Margin = new Thickness(0, 14, 0, 0),
                IsHitTestVisible = false
            };

            _bulletCanvas = new Canvas
            {
                Margin = new Thickness(0, 16, 0, 0),
                ClipToBounds = true,
                IsHitTestVisible = false
            };

            root.Children.Add(_bulletCanvas);
            root.Children.Add(_pinnedPanel);
            Content = root;

            SourceInitialized += (s, e) => NativeWin32.MakeClickThroughTopmost(this);
        }

        public void UpdatePinned(List<DanmakuItem> pinnedItems)
        {
            _pinnedPanel.Children.Clear();
            if (pinnedItems == null || pinnedItems.Count == 0) return;

            foreach (var item in pinnedItems.Take(2))
            {
                var border = new Border
                {
                    Background = new SolidColorBrush(Color.FromArgb(228, 15, 23, 42)),
                    BorderBrush = new SolidColorBrush(Color.FromRgb(251, 191, 36)),
                    BorderThickness = new Thickness(2),
                    CornerRadius = new CornerRadius(999),
                    Padding = new Thickness(18, 7, 18, 7),
                    Margin = new Thickness(0, 0, 0, 6),
                    Effect = new DropShadowEffect
                    {
                        Color = Colors.Black,
                        BlurRadius = 14,
                        ShadowDepth = 2,
                        Opacity = 0.75
                    }
                };

                var sp = new StackPanel { Orientation = Orientation.Horizontal };
                sp.Children.Add(new TextBlock
                {
                    Text = "📌 " + item.author + "：",
                    Foreground = new SolidColorBrush(Color.FromRgb(252, 211, 77)),
                    FontSize = 18,
                    FontWeight = FontWeights.Bold,
                    FontFamily = new FontFamily("Microsoft JhengHei UI, Segoe UI")
                });
                sp.Children.Add(new TextBlock
                {
                    Text = item.text,
                    Foreground = Brushes.White,
                    FontSize = 18,
                    FontWeight = FontWeights.ExtraBold,
                    FontFamily = new FontFamily("Microsoft JhengHei UI, Segoe UI"),
                    MaxWidth = SystemParameters.PrimaryScreenWidth * 0.7,
                    TextTrimming = TextTrimming.CharacterEllipsis
                });

                border.Child = sp;
                _pinnedPanel.Children.Add(border);
            }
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
                Background = new SolidColorBrush(Color.FromArgb(196, 2, 6, 23)),
                BorderBrush = new SolidColorBrush(Color.FromArgb(60, 255, 255, 255)),
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(999),
                Padding = new Thickness(16, 6, 18, 6),
                IsHitTestVisible = false,
                Effect = new DropShadowEffect
                {
                    Color = Colors.Black,
                    BlurRadius = 10,
                    ShadowDepth = 2,
                    Opacity = 0.85
                }
            };

            var row = new StackPanel { Orientation = Orientation.Horizontal };
            row.Children.Add(new TextBlock
            {
                Text = item.author + "  ",
                Foreground = new SolidColorBrush(Color.FromArgb(205, 226, 232, 240)),
                FontSize = 16,
                FontWeight = FontWeights.SemiBold,
                VerticalAlignment = VerticalAlignment.Center,
                FontFamily = new FontFamily("Microsoft JhengHei UI, Segoe UI")
            });
            row.Children.Add(new TextBlock
            {
                Text = item.text,
                Foreground = new SolidColorBrush(textColor),
                FontSize = 24,
                FontWeight = FontWeights.Black,
                VerticalAlignment = VerticalAlignment.Center,
                FontFamily = new FontFamily("Microsoft JhengHei UI, Segoe UI")
            });
            pill.Child = row;

            pill.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
            double pillWidth = Math.Max(180, pill.DesiredSize.Width);
            double screenWidth = SystemParameters.PrimaryScreenWidth;

            int lane = _laneCursor % LaneCount;
            _laneCursor++;
            double topOffset = (_pinnedPanel.Children.Count > 0 ? 74 : 20) + lane * 56;

            Canvas.SetTop(pill, topOffset);
            Canvas.SetLeft(pill, screenWidth + 20);
            _bulletCanvas.Children.Add(pill);

            double durationSec = Math.Min(13.0, Math.Max(8.0, 8.5 + item.text.Length * 0.08));
            var anim = new DoubleAnimation
            {
                From = screenWidth + 20,
                To = -pillWidth - 40,
                Duration = TimeSpan.FromSeconds(durationSec),
                FillBehavior = FillBehavior.Stop
            };
            anim.Completed += (s, e) => _bulletCanvas.Children.Remove(pill);
            pill.BeginAnimation(Canvas.LeftProperty, anim);
        }

        public void ClearBullets()
        {
            _bulletCanvas.Children.Clear();
        }
    }

    public class QrCornerWindow : Window
    {
        private readonly Image _qrImage;
        private readonly TextBlock _codeBadge;
        private readonly TextBlock _titleText;
        private readonly Button _expandBtn;
        private readonly Button _danmakuBtn;
        private bool _expanded = false;
        private bool _danmakuOn = true;

        public event Action<bool> DanmakuToggled;
        public event Action SwitchWallRequested;
        public event Action QuitRequested;

        public QrCornerWindow(string wallId, string wallTitle, BitmapSource qrBitmap)
        {
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            Topmost = true;
            ShowInTaskbar = false;
            ResizeMode = ResizeMode.NoResize;
            SizeToContent = SizeToContent.WidthAndHeight;

            var card = new Border
            {
                Background = new SolidColorBrush(Color.FromArgb(245, 255, 255, 255)),
                BorderBrush = new SolidColorBrush(Color.FromRgb(203, 213, 225)),
                BorderThickness = new Thickness(1.2),
                CornerRadius = new CornerRadius(14),
                Padding = new Thickness(8),
                Margin = new Thickness(8),
                Cursor = Cursors.SizeAll,
                Effect = new DropShadowEffect
                {
                    Color = Colors.Black,
                    BlurRadius = 16,
                    ShadowDepth = 3,
                    Opacity = 0.28
                }
            };

            var stack = new StackPanel { Width = 104 };

            // Top micro bar
            var topBar = new DockPanel { Margin = new Thickness(0, 0, 0, 5) };
            _codeBadge = new TextBlock
            {
                Text = "● " + wallId,
                FontSize = 10,
                FontWeight = FontWeights.ExtraBold,
                Foreground = new SolidColorBrush(Color.FromRgb(67, 56, 202)),
                VerticalAlignment = VerticalAlignment.Center,
                FontFamily = new FontFamily("Segoe UI, Microsoft JhengHei UI")
            };
            DockPanel.SetDock(_codeBadge, Dock.Left);
            topBar.Children.Add(_codeBadge);

            var btnRow = new StackPanel
            {
                Orientation = Orientation.Horizontal,
                HorizontalAlignment = HorizontalAlignment.Right
            };
            _expandBtn = MakeMiniBtn("⛶", "放大／縮小 QR Code");
            _expandBtn.Click += (s, e) => ToggleExpand(stack);
            _danmakuBtn = MakeMiniBtn("💬", "暫停／開啟彈幕");
            _danmakuBtn.Foreground = new SolidColorBrush(Color.FromRgb(5, 150, 105));
            _danmakuBtn.Click += (s, e) =>
            {
                _danmakuOn = !_danmakuOn;
                _danmakuBtn.Opacity = _danmakuOn ? 1.0 : 0.35;
                if (DanmakuToggled != null) DanmakuToggled(_danmakuOn);
            };
            btnRow.Children.Add(_expandBtn);
            btnRow.Children.Add(_danmakuBtn);
            topBar.Children.Add(btnRow);
            stack.Children.Add(topBar);

            // QR Code Image
            _qrImage = new Image
            {
                Source = qrBitmap,
                Width = 100,
                Height = 100,
                Stretch = Stretch.Uniform,
                HorizontalAlignment = HorizontalAlignment.Center
            };
            stack.Children.Add(_qrImage);

            _titleText = new TextBlock
            {
                Text = string.IsNullOrWhiteSpace(wallTitle) ? "掃碼發彈幕" : wallTitle,
                FontSize = 10,
                FontWeight = FontWeights.Bold,
                Foreground = new SolidColorBrush(Color.FromRgb(51, 65, 85)),
                TextAlignment = TextAlignment.Center,
                TextTrimming = TextTrimming.CharacterEllipsis,
                Margin = new Thickness(0, 4, 0, 0),
                FontFamily = new FontFamily("Microsoft JhengHei UI, Segoe UI")
            };
            stack.Children.Add(_titleText);

            // Bottom micro actions
            var bottomRow = new StackPanel
            {
                Orientation = Orientation.Horizontal,
                HorizontalAlignment = HorizontalAlignment.Center,
                Margin = new Thickness(0, 4, 0, 0)
            };
            var switchBtn = MakeMiniTextBtn("換課堂");
            switchBtn.Click += (s, e) => { if (SwitchWallRequested != null) SwitchWallRequested(); };
            var closeBtn = MakeMiniTextBtn("關閉");
            closeBtn.Foreground = new SolidColorBrush(Color.FromRgb(225, 29, 72));
            closeBtn.Click += (s, e) => { if (QuitRequested != null) QuitRequested(); };
            bottomRow.Children.Add(switchBtn);
            bottomRow.Children.Add(closeBtn);
            stack.Children.Add(bottomRow);

            card.Child = stack;
            Content = card;

            card.MouseLeftButtonDown += (s, e) =>
            {
                if (e.LeftButton == MouseButtonState.Pressed)
                {
                    try { DragMove(); } catch { }
                }
            };

            SourceInitialized += (s, e) => NativeWin32.MakeNonActivatingTopmost(this);
            Loaded += (s, e) =>
            {
                Left = Math.Max(12, SystemParameters.WorkArea.Right - ActualWidth - 18);
                Top = Math.Max(12, SystemParameters.WorkArea.Bottom - ActualHeight - 48);
            };
        }

        private void ToggleExpand(StackPanel stack)
        {
            _expanded = !_expanded;
            stack.Width = _expanded ? 224 : 104;
            _qrImage.Width = _expanded ? 220 : 100;
            _qrImage.Height = _expanded ? 220 : 100;
            _titleText.FontSize = _expanded ? 13 : 10;
            _codeBadge.FontSize = _expanded ? 12 : 10;
            UpdateLayout();
            if (Left + ActualWidth > SystemParameters.PrimaryScreenWidth - 8)
                Left = Math.Max(8, SystemParameters.PrimaryScreenWidth - ActualWidth - 12);
            if (Top + ActualHeight > SystemParameters.PrimaryScreenHeight - 8)
                Top = Math.Max(8, SystemParameters.PrimaryScreenHeight - ActualHeight - 12);
        }

        public void SetDanmakuState(bool on)
        {
            _danmakuOn = on;
            _danmakuBtn.Opacity = on ? 1.0 : 0.35;
        }

        public void UpdateMeta(string wallId, string wallTitle, BitmapSource qrBitmap)
        {
            _codeBadge.Text = "● " + wallId;
            _titleText.Text = string.IsNullOrWhiteSpace(wallTitle) ? "掃碼發彈幕" : wallTitle;
            if (qrBitmap != null) _qrImage.Source = qrBitmap;
        }

        private static Button MakeMiniBtn(string text, string tip)
        {
            return new Button
            {
                Content = text,
                ToolTip = tip,
                FontSize = 11,
                Padding = new Thickness(3, 0, 3, 0),
                Margin = new Thickness(2, 0, 0, 0),
                Background = Brushes.Transparent,
                BorderThickness = new Thickness(0),
                Foreground = new SolidColorBrush(Color.FromRgb(71, 85, 105)),
                Cursor = Cursors.Hand
            };
        }

        private static Button MakeMiniTextBtn(string text)
        {
            return new Button
            {
                Content = text,
                FontSize = 10,
                FontWeight = FontWeights.Bold,
                Padding = new Thickness(6, 2, 6, 2),
                Margin = new Thickness(2, 0, 2, 0),
                Background = new SolidColorBrush(Color.FromRgb(241, 245, 249)),
                BorderThickness = new Thickness(0),
                Foreground = new SolidColorBrush(Color.FromRgb(71, 85, 105)),
                Cursor = Cursors.Hand,
                FontFamily = new FontFamily("Microsoft JhengHei UI, Segoe UI")
            };
        }
    }

    public class LauncherWindow : Window
    {
        private readonly TextBox _input;
        private readonly TextBlock _status;
        private readonly Button _startBtn;

        public event Func<string, string, Task<string>> LaunchRequested;

        public LauncherWindow(string initialCode, List<string> recentCodes)
        {
            Title = "Wallplus 透明彈幕小幫手";
            Width = 430;
            Height = 360;
            ResizeMode = ResizeMode.NoResize;
            WindowStartupLocation = WindowStartupLocation.CenterScreen;
            Background = new SolidColorBrush(Color.FromRgb(15, 23, 42));
            Foreground = Brushes.White;

            var root = new StackPanel { Margin = new Thickness(22) };

            root.Children.Add(new TextBlock
            {
                Text = "Wallplus 透明彈幕小幫手",
                FontSize = 20,
                FontWeight = FontWeights.Black,
                Foreground = Brushes.White,
                FontFamily = new FontFamily("Microsoft JhengHei UI, Segoe UI")
            });

            root.Children.Add(new TextBlock
            {
                Text = "播放 PowerPoint 時直接透明飄彈幕，滑鼠完全穿透不擋簡報！",
                FontSize = 12,
                Foreground = new SolidColorBrush(Color.FromRgb(148, 163, 184)),
                Margin = new Thickness(0, 4, 0, 16),
                FontFamily = new FontFamily("Microsoft JhengHei UI, Segoe UI")
            });

            root.Children.Add(new TextBlock
            {
                Text = "請輸入 6 碼課堂代碼或貼上 Wallplus 網址：",
                FontSize = 12,
                FontWeight = FontWeights.Bold,
                Foreground = new SolidColorBrush(Color.FromRgb(226, 232, 240)),
                Margin = new Thickness(0, 0, 0, 6),
                FontFamily = new FontFamily("Microsoft JhengHei UI, Segoe UI")
            });

            _input = new TextBox
            {
                Text = initialCode ?? "",
                FontSize = 15,
                FontWeight = FontWeights.Bold,
                Padding = new Thickness(10, 8, 10, 8),
                Background = new SolidColorBrush(Color.FromRgb(30, 41, 59)),
                Foreground = Brushes.White,
                CaretBrush = Brushes.White,
                BorderBrush = new SolidColorBrush(Color.FromRgb(99, 102, 241)),
                BorderThickness = new Thickness(1.5)
            };
            root.Children.Add(_input);

            if (recentCodes != null && recentCodes.Count > 0)
            {
                var chipWrap = new WrapPanel { Margin = new Thickness(0, 8, 0, 0) };
                foreach (var code in recentCodes.Take(5))
                {
                    var chip = new Button
                    {
                        Content = code,
                        FontSize = 11,
                        FontWeight = FontWeights.Bold,
                        Padding = new Thickness(9, 3, 9, 3),
                        Margin = new Thickness(0, 0, 6, 4),
                        Background = new SolidColorBrush(Color.FromRgb(49, 46, 129)),
                        Foreground = new SolidColorBrush(Color.FromRgb(224, 231, 255)),
                        BorderThickness = new Thickness(0),
                        Cursor = Cursors.Hand
                    };
                    var c = code;
                    chip.Click += async (s, e) =>
                    {
                        _input.Text = c;
                        await TriggerLaunch();
                    };
                    chipWrap.Children.Add(chip);
                }
                root.Children.Add(chipWrap);
            }

            _status = new TextBlock
            {
                Text = "",
                FontSize = 12,
                Foreground = new SolidColorBrush(Color.FromRgb(253, 164, 175)),
                Margin = new Thickness(0, 8, 0, 0),
                MinHeight = 18,
                FontFamily = new FontFamily("Microsoft JhengHei UI, Segoe UI")
            };
            root.Children.Add(_status);

            _startBtn = new Button
            {
                Content = "🚀 啟動透明彈幕覆蓋層",
                FontSize = 14,
                FontWeight = FontWeights.ExtraBold,
                Padding = new Thickness(12, 11, 12, 11),
                Margin = new Thickness(0, 10, 0, 0),
                Background = new SolidColorBrush(Color.FromRgb(79, 70, 229)),
                Foreground = Brushes.White,
                BorderThickness = new Thickness(0),
                Cursor = Cursors.Hand,
                FontFamily = new FontFamily("Microsoft JhengHei UI, Segoe UI")
            };
            _startBtn.Click += async (s, e) => await TriggerLaunch();
            root.Children.Add(_startBtn);

            root.Children.Add(new TextBlock
            {
                Text = "• 平時只在右下角顯示可拖曳的迷你 QR Code（點 ⛶ 可放大）\n• 學員發彈幕時直接透明飄過 PowerPoint 全螢幕簡報\n• 右下角系統匣 W+ 圖示點右鍵可隨時切換課堂或關閉",
                FontSize = 11,
                Foreground = new SolidColorBrush(Color.FromRgb(148, 163, 184)),
                Margin = new Thickness(0, 16, 0, 0),
                LineHeight = 19,
                FontFamily = new FontFamily("Microsoft JhengHei UI, Segoe UI")
            });

            _input.KeyDown += async (s, e) =>
            {
                if (e.Key == Key.Enter)
                {
                    e.Handled = true;
                    await TriggerLaunch();
                }
            };

            Content = root;
            Loaded += (s, e) => { _input.Focus(); _input.SelectAll(); };
        }

        private async Task TriggerLaunch()
        {
            string raw = (_input.Text ?? "").Trim();
            if (string.IsNullOrEmpty(raw))
            {
                _status.Text = "請輸入課堂代碼（例如 WP3A7K）或 Wallplus 網址";
                return;
            }

            string baseUrl = "https://wallplus.vercel.app";
            string wallId = "";

            if (raw.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
                raw.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            {
                try
                {
                    var uri = new Uri(raw);
                    baseUrl = uri.GetLeftPart(UriPartial.Authority);
                    var m = Regex.Match(uri.AbsolutePath, @"^/(?:wall|w)/([a-zA-Z0-9_-]+)");
                    if (m.Success) wallId = m.Groups[1].Value;
                }
                catch { }
            }
            else
            {
                wallId = Regex.Replace(raw, @"[^a-zA-Z0-9_-]", "");
            }

            if (wallId.Length < 3)
            {
                _status.Text = "找不到有效的課堂代碼，請確認後重試";
                return;
            }

            _startBtn.IsEnabled = false;
            _startBtn.Content = "連線課堂中...";
            _status.Text = "";

            string err = null;
            if (LaunchRequested != null)
            {
                err = await LaunchRequested(wallId, baseUrl);
            }

            if (!string.IsNullOrEmpty(err))
            {
                _status.Text = err;
                _startBtn.IsEnabled = true;
                _startBtn.Content = "🚀 啟動透明彈幕覆蓋層";
            }
        }
    }

    public class OverlayApp : Application
    {
        private DanmakuStageWindow _stageWin;
        private QrCornerWindow _qrWin;
        private LauncherWindow _launcherWin;
        private WinForms.NotifyIcon _tray;

        private DispatcherTimer _pollTimer;
        private DispatcherTimer _topmostTimer;
        private string _wallId = "";
        private string _baseUrl = "https://wallplus.vercel.app";
        private bool _danmakuEnabled = true;
        private bool _initializedFeed = false;
        private bool _polling = false;
        private readonly HashSet<string> _seenIds = new HashSet<string>();
        private readonly JavaScriptSerializer _json = new JavaScriptSerializer();

        private static string RecentFilePath
        {
            get
            {
                string dir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
                    "WallplusOverlay");
                Directory.CreateDirectory(dir);
                return Path.Combine(dir, "recent.txt");
            }
        }

        private static List<string> LoadRecent()
        {
            try
            {
                if (File.Exists(RecentFilePath))
                {
                    return File.ReadAllLines(RecentFilePath, Encoding.UTF8)
                        .Select(l => l.Trim())
                        .Where(l => l.Length >= 3)
                        .Distinct()
                        .Take(5)
                        .ToList();
                }
            }
            catch { }
            return new List<string>();
        }

        private static void SaveRecent(string code)
        {
            try
            {
                var list = LoadRecent().Where(c => !string.Equals(c, code, StringComparison.OrdinalIgnoreCase)).ToList();
                list.Insert(0, code);
                File.WriteAllLines(RecentFilePath, list.Take(5), Encoding.UTF8);
            }
            catch { }
        }

        protected override void OnStartup(StartupEventArgs e)
        {
            base.OnStartup(e);
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
            ShutdownMode = ShutdownMode.OnExplicitShutdown;

            InitTray();
            OpenLauncher();
        }

        private void InitTray()
        {
            _tray = new WinForms.NotifyIcon();
            try
            {
                _tray.Icon = Drawing.Icon.ExtractAssociatedIcon(System.Reflection.Assembly.GetExecutingAssembly().Location);
            }
            catch
            {
                _tray.Icon = Drawing.SystemIcons.Application;
            }
            _tray.Text = "Wallplus 透明彈幕小幫手";
            _tray.Visible = true;
            _tray.DoubleClick += (s, e) => Dispatcher.Invoke(OpenLauncher);
            RebuildTrayMenu();
        }

        private void RebuildTrayMenu()
        {
            if (_tray == null) return;
            var menu = new WinForms.ContextMenuStrip();
            var header = new WinForms.ToolStripMenuItem(
                string.IsNullOrEmpty(_wallId) ? "Wallplus 透明彈幕小幫手" : "課堂代碼：" + _wallId)
            { Enabled = false };
            menu.Items.Add(header);
            menu.Items.Add(new WinForms.ToolStripSeparator());

            var switchItem = new WinForms.ToolStripMenuItem("切換課堂代碼...");
            switchItem.Click += (s, e) => Dispatcher.Invoke(OpenLauncher);
            menu.Items.Add(switchItem);

            if (_qrWin != null)
            {
                var toggleQr = new WinForms.ToolStripMenuItem(_qrWin.IsVisible ? "暫時隱藏 QR Code" : "顯示角落 QR Code");
                toggleQr.Click += (s, e) => Dispatcher.Invoke(() =>
                {
                    if (_qrWin.IsVisible) _qrWin.Hide();
                    else
                    {
                        _qrWin.Show();
                        NativeWin32.AssertTopmost(_qrWin);
                    }
                    RebuildTrayMenu();
                });
                menu.Items.Add(toggleQr);

                var toggleDm = new WinForms.ToolStripMenuItem(_danmakuEnabled ? "暫停飛彈幕" : "恢復飛彈幕");
                toggleDm.Click += (s, e) => Dispatcher.Invoke(() =>
                {
                    _danmakuEnabled = !_danmakuEnabled;
                    if (!_danmakuEnabled && _stageWin != null) _stageWin.ClearBullets();
                    if (_qrWin != null) _qrWin.SetDanmakuState(_danmakuEnabled);
                    RebuildTrayMenu();
                });
                menu.Items.Add(toggleDm);
            }

            menu.Items.Add(new WinForms.ToolStripSeparator());
            var quitItem = new WinForms.ToolStripMenuItem("關閉 Wallplus 透明彈幕小幫手");
            quitItem.Click += (s, e) => Dispatcher.Invoke(QuitAll);
            menu.Items.Add(quitItem);

            _tray.ContextMenuStrip = menu;
        }

        private void OpenLauncher()
        {
            if (_launcherWin != null && _launcherWin.IsVisible)
            {
                _launcherWin.Activate();
                return;
            }
            var recent = LoadRecent();
            _launcherWin = new LauncherWindow(
                string.IsNullOrEmpty(_wallId) ? (recent.FirstOrDefault() ?? "") : _wallId,
                recent);
            _launcherWin.LaunchRequested += StartWallOverlayAsync;
            _launcherWin.Closed += (s, e) =>
            {
                _launcherWin = null;
                if (_stageWin == null) QuitAll();
            };
            _launcherWin.Show();
        }

        private async Task<string> StartWallOverlayAsync(string wallId, string baseUrl)
        {
            try
            {
                var feed = await FetchFeedAsync(baseUrl, wallId);
                if (feed == null) return "無法連線到此課堂，請確認課堂代碼與網路連線";

                BitmapSource qrImg = await FetchQrBitmapAsync(baseUrl, feed.joinUrl);

                _wallId = wallId;
                _baseUrl = baseUrl;
                _seenIds.Clear();
                _initializedFeed = false;
                SaveRecent(wallId);

                if (_stageWin == null)
                {
                    _stageWin = new DanmakuStageWindow();
                    _stageWin.Show();
                }
                else
                {
                    _stageWin.ClearBullets();
                }

                if (_qrWin == null)
                {
                    _qrWin = new QrCornerWindow(wallId, feed.title, qrImg);
                    _qrWin.DanmakuToggled += (on) =>
                    {
                        _danmakuEnabled = on;
                        if (!on && _stageWin != null) _stageWin.ClearBullets();
                        RebuildTrayMenu();
                    };
                    _qrWin.SwitchWallRequested += OpenLauncher;
                    _qrWin.QuitRequested += QuitAll;
                    _qrWin.Show();
                }
                else
                {
                    _qrWin.UpdateMeta(wallId, feed.title, qrImg);
                    _qrWin.Show();
                }

                ProcessFeed(feed);
                StartTimers();
                RebuildTrayMenu();

                if (_launcherWin != null)
                {
                    _launcherWin.Close();
                    _launcherWin = null;
                }
                return null;
            }
            catch (Exception ex)
            {
                return "連線失敗：" + ex.Message;
            }
        }

        private void StartTimers()
        {
            if (_pollTimer == null)
            {
                _pollTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(1500) };
                _pollTimer.Tick += async (s, e) =>
                {
                    if (_polling || string.IsNullOrEmpty(_wallId)) return;
                    _polling = true;
                    try
                    {
                        var feed = await FetchFeedAsync(_baseUrl, _wallId);
                        if (feed != null) ProcessFeed(feed);
                    }
                    catch { }
                    finally { _polling = false; }
                };
                _pollTimer.Start();
            }

            if (_topmostTimer == null)
            {
                _topmostTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(2) };
                _topmostTimer.Tick += (s, e) =>
                {
                    NativeWin32.AssertTopmost(_stageWin);
                    NativeWin32.AssertTopmost(_qrWin);
                };
                _topmostTimer.Start();
            }
        }

        private void ProcessFeed(OverlayFeed feed)
        {
            if (_stageWin == null || feed == null || feed.danmaku == null) return;

            var pinned = feed.danmaku.Where(m => m.pinned && !m.answered).ToList();
            _stageWin.UpdatePinned(pinned);

            if (!_initializedFeed)
            {
                _initializedFeed = true;
                long nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
                var fresh = new List<DanmakuItem>();
                foreach (var m in feed.danmaku)
                {
                    if (string.IsNullOrEmpty(m.id)) continue;
                    _seenIds.Add(m.id);
                    if (nowMs - m.createdAt <= 10000) fresh.Add(m);
                }
                if (_danmakuEnabled)
                {
                    fresh.Reverse();
                    foreach (var m in fresh) _stageWin.SpawnBullet(m);
                }
                return;
            }

            var incoming = new List<DanmakuItem>();
            foreach (var m in feed.danmaku)
            {
                if (string.IsNullOrEmpty(m.id)) continue;
                if (_seenIds.Add(m.id)) incoming.Add(m);
            }

            if (_danmakuEnabled && incoming.Count > 0)
            {
                incoming.Reverse();
                foreach (var m in incoming) _stageWin.SpawnBullet(m);
            }
        }

        private async Task<OverlayFeed> FetchFeedAsync(string baseUrl, string wallId)
        {
            string url = baseUrl.TrimEnd('/') + "/api/overlay/feed?wallId=" + Uri.EscapeDataString(wallId);
            using (var wc = new WebClient { Encoding = Encoding.UTF8 })
            {
                string raw = await wc.DownloadStringTaskAsync(url);
                return _json.Deserialize<OverlayFeed>(raw);
            }
        }

        private static async Task<BitmapSource> FetchQrBitmapAsync(string baseUrl, string joinUrl)
        {
            try
            {
                string url = baseUrl.TrimEnd('/') + "/api/overlay/qr?url=" + Uri.EscapeDataString(joinUrl);
                using (var wc = new WebClient())
                {
                    byte[] bytes = await wc.DownloadDataTaskAsync(url);
                    var bmp = new BitmapImage();
                    using (var ms = new MemoryStream(bytes))
                    {
                        bmp.BeginInit();
                        bmp.CacheOption = BitmapCacheOption.OnLoad;
                        bmp.StreamSource = ms;
                        bmp.EndInit();
                    }
                    bmp.Freeze();
                    return bmp;
                }
            }
            catch
            {
                return null;
            }
        }

        private void QuitAll()
        {
            try { if (_pollTimer != null) _pollTimer.Stop(); } catch { }
            try { if (_topmostTimer != null) _topmostTimer.Stop(); } catch { }
            try { if (_tray != null) { _tray.Visible = false; _tray.Dispose(); } } catch { }
            try { if (_qrWin != null) _qrWin.Close(); } catch { }
            try { if (_stageWin != null) _stageWin.Close(); } catch { }
            try { if (_launcherWin != null) _launcherWin.Close(); } catch { }
            Shutdown();
        }

        [STAThread]
        public static void Main()
        {
            var app = new OverlayApp();
            app.Run();
        }
    }
}
