import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = WideViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

/// The game stays wide however the iPad is held (docs/ios.md "The game stays wide"). The app allows every
/// orientation, because iPadOS 26 shows a landscape-only app as a band with black bars when the iPad is held
/// upright, and the page turns its own content (src/ui/stayWide.ts). From iPadOS 26 the app also asks the
/// system not to turn the screen at all while it is wide. That is a wish the system may refuse; then the
/// page's turn does the work, as in Safari.
class WideViewController: CAPBridgeViewController {
    override func viewDidLoad() {
        // Capacitor reads the iPhone's list only; the iPad's own list says what is allowed here.
        super.viewDidLoad()
        UIDevice.current.beginGeneratingDeviceOrientationNotifications()
        NotificationCenter.default.addObserver(self, selector: #selector(heldAnotherWay), name: UIDevice.orientationDidChangeNotification, object: nil)
    }

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        return UIDevice.current.userInterfaceIdiom == .pad ? .all : super.supportedInterfaceOrientations
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        heldAnotherWay()
    }

    override func viewWillTransition(to size: CGSize, with coordinator: UIViewControllerTransitionCoordinator) {
        super.viewWillTransition(to: size, with: coordinator)
        coordinator.animate(alongsideTransition: nil) { [weak self] _ in self?.heldAnotherWay() }
    }

    @objc private func heldAnotherWay() {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) { setNeedsUpdateOfPrefersInterfaceOrientationLocked() }
        #endif
    }

    #if compiler(>=6.2)
    /// Wide, and not held the other wide way up (then the system must be free to turn the picture over).
    @available(iOS 26.0, *)
    override var prefersInterfaceOrientationLocked: Bool {
        guard let screen = view.window?.windowScene?.effectiveGeometry.interfaceOrientation, screen.isLandscape else { return false }
        // The device's landscape left is the screen's landscape right: UIKit names them from opposite sides.
        switch UIDevice.current.orientation {
        case .landscapeLeft: return screen == .landscapeRight
        case .landscapeRight: return screen == .landscapeLeft
        default: return true
        }
    }
    #endif
}
