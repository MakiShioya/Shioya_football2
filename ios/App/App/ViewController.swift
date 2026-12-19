import UIKit
import Capacitor
import WebKit

// 司令塔となるクラス（しおや将棋から移植・フットボール用に修正）
class ViewController: CAPBridgeViewController {
    
    override func viewDidLoad() {
        super.viewDidLoad()
        
        print("⚡️ --------------------------------------------------")
        print("⚡️ しおやフットボール 司令塔が起動しました！")
        
        if let bridge = self.bridge {
            // 将棋エンジンなどの不要なプラグイン登録は削除し、共通の認証系だけを残します
            
            bridge.registerPluginInstance(AuthPlugin())
            print("⚡️ AuthPlugin を登録しました")
            
            bridge.registerPluginInstance(GoogleAuthPlugin())
            print("⚡️ GoogleAuthPlugin を登録しました")
            
            bridge.registerPluginInstance(AdMobPlugin())
            print("⚡️ AdMobPlugin を登録しました")

            bridge.registerPluginInstance(AppIconPlugin())
            print("⚡️ AppIconPlugin を登録しました")
        }
        
        // --- 画面表示の最適化スクリプト（ノッチ対策・ズーム禁止） ---
        let selectionNoneScript = """
            // 1. テキスト選択とメニューを禁止
            var style = document.createElement('style');
            style.innerHTML = '* { -webkit-user-select: none !important; -webkit-touch-callout: none !important; } input, textarea { -webkit-user-select: text !important; }';
            document.head.appendChild(style);

            // 2. ピンチズーム禁止 ＆ ノッチ対策（viewport-fit=cover）
            var meta = document.createElement('meta');
            meta.name = 'viewport';
            meta.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';
            document.getElementsByTagName('head')[0].appendChild(meta);

            // 3. ジェスチャーによるズーム防止
            document.addEventListener('gesturestart', function (e) {
                e.preventDefault();
            });
        """
                
        let userScript = WKUserScript(
            source: selectionNoneScript,
            injectionTime: .atDocumentEnd,
            forMainFrameOnly: true
        )
                
        self.webView?.configuration.userContentController.addUserScript(userScript)

        // App Store 用のスクリーンショットを撮るとき（起動の引数 -screenshotMode。ふつうの起動では付かない）は、
        // 広告の場所を空けず、下のメニューを一番下に（common.css の html[data-shot]）。2026-12-18
        if ProcessInfo.processInfo.arguments.contains("-screenshotMode") {
            let shot = WKUserScript(source: "document.documentElement.setAttribute('data-shot', '1');", injectionTime: .atDocumentStart, forMainFrameOnly: true)
            self.webView?.configuration.userContentController.addUserScript(shot)
        }

        // 起動の絵（Splash）と同じ茶色を、画面が描かれる前の地の色に（白い一瞬を出さない。2026-12-18）
        let splashColor = UIColor(red: 0x42 / 255.0, green: 0x24 / 255.0, blue: 0x15 / 255.0, alpha: 1)
        self.view.backgroundColor = splashColor
        self.webView?.isOpaque = false
        self.webView?.backgroundColor = splashColor
        self.webView?.scrollView.backgroundColor = splashColor

        // 画面を移るときのちらつき（前の画面が消えて、新しい画面が描かれるまでの空白）を見せない（2026-12-18）
        // 移り始めたら前の画面の写しを上に重ね、新しい画面が描き終わったと theme.js が知らせたら（shioyaPaint）溶かして消す
        self.webView?.configuration.userContentController.add(PaintMessageHandler(owner: self), name: "shioyaPaint")
        // アプリの中で移るとき（theme.js の shioyaGo）は、ロード画面が描かれた後の本当の見た目を撮って重ねてから移る（2026-12-19）
        self.webView?.configuration.userContentController.add(LeaveMessageHandler(owner: self), name: "shioyaLeave")
        loadingObservation = self.webView?.observe(\.isLoading, options: [.new]) { [weak self] wv, _ in
            DispatchQueue.main.async {
                guard let self = self else { return }
                if wv.isLoading { self.showCover() } else { self.removeCover(after: 1.5) } // 知らせが来ないとき（外のサイトなど）の念のため
            }
        }
        print("⚡️ システムスクリプトを注入しました")
        
        print("⚡️ --------------------------------------------------")
    }

    // ---- 画面を移るときの写し（2026-12-18） ----
    private var cover: UIView?
    private var coverToken = 0
    private var loadingObservation: NSKeyValueObservation?

    func showCover() {
        guard cover == nil, let wv = webView, let snap = wv.snapshotView(afterScreenUpdates: false) else { return }
        snap.frame = wv.frame
        view.insertSubview(snap, aboveSubview: wv) // 広告（後から足した物）よりは下
        cover = snap
        coverToken += 1
        removeCover(after: 4.0) // 何かあっても4秒で外す
    }

    // theme.js の「移ります」（shioyaLeave）：今の見た目（ロード画面）を takeSnapshot で撮って重ね、撮れたら theme.js に移ってもらう。
    // snapshotView(afterScreenUpdates: false) は押す前の古い見た目を返すことがあり、ロード画面の後に前の画面が一瞬戻って見えたため
    func coverThenLeave() {
        let leave = { [weak self] in _ = self?.webView?.evaluateJavaScript("window.shioyaLeaveGo && window.shioyaLeaveGo()", completionHandler: nil) }
        guard cover == nil, let wv = webView else { leave(); return }
        let cfg = WKSnapshotConfiguration()
        cfg.afterScreenUpdates = true
        wv.takeSnapshot(with: cfg) { [weak self] image, _ in
            guard let self = self, let image = image, let wv = self.webView, self.cover == nil else { leave(); return }
            let iv = UIImageView(image: image)
            iv.frame = wv.frame
            iv.contentMode = .scaleToFill
            self.view.insertSubview(iv, aboveSubview: wv) // 広告（後から足した物）よりは下
            self.cover = iv
            self.coverToken += 1
            self.removeCover(after: 4.0) // 何かあっても4秒で外す
            leave()
        }
    }

    func removeCover(after delay: TimeInterval = 0) {
        guard cover != nil else { return }
        let token = coverToken
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
            guard let self = self, let c = self.cover, token == self.coverToken else { return }
            self.cover = nil
            UIView.animate(withDuration: 0.12, animations: { c.alpha = 0 }, completion: { _ in c.removeFromSuperview() })
        }
    }
}

// theme.js からの「描き終わった」の知らせ（webkit.messageHandlers.shioyaPaint）。強い参照の輪を作らないよう、間に挟む
class PaintMessageHandler: NSObject, WKScriptMessageHandler {
    weak var owner: ViewController?
    init(owner: ViewController) { self.owner = owner }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        DispatchQueue.main.async { self.owner?.removeCover() }
    }
}

// theme.js からの「移ります」の知らせ（webkit.messageHandlers.shioyaLeave）
class LeaveMessageHandler: NSObject, WKScriptMessageHandler {
    weak var owner: ViewController?
    init(owner: ViewController) { self.owner = owner }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        DispatchQueue.main.async { self.owner?.coverThenLeave() }
    }
}
