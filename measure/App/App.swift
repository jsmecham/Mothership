import UIKit

let env = ProcessInfo.processInfo.environment

@main final class AppDelegate: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    let window = UIWindow(frame: UIScreen.main.bounds)
    let list = List()
    window.rootViewController = env["NAV"] == "1" ? UINavigationController(rootViewController: list) : list
    window.makeKeyAndVisible()
    self.window = window
    return true
  }
}

/// A scroll view with the system's refresh control, sampled at every frame.
final class List: UIViewController, UIGestureRecognizerDelegate {
  let scroll = UIScrollView(), refresh = UIRefreshControl()
  var finger: CGFloat?, start: CGFloat = 0, rows = ["ms,finger,offset,shown,refreshing,tracking,inset,event"], event = "", began = CACurrentMediaTime(), rest: CGFloat = 0
  override func viewDidLoad() {
    title = "List"
    view.backgroundColor = .systemBackground
    let height = Double(env["HEIGHT"] ?? "0")!
    if env["NAV"] != "1" { scroll.contentInsetAdjustmentBehavior = .never }
    scroll.frame = height > 0 ? CGRect(x: 0, y: 60, width: UIScreen.main.bounds.width, height: height) : UIScreen.main.bounds
    scroll.contentSize = CGSize(width: 100, height: 3000)
    scroll.alwaysBounceVertical = true
    scroll.refreshControl = refresh
    view.addSubview(scroll)
    refresh.addAction(UIAction { [unowned self] _ in
      event += "fired"
      DispatchQueue.main.asyncAfter(deadline: .now() + 3) { self.event += "ending"; self.refresh.endRefreshing() }
    }, for: .valueChanged)
    let touch = UILongPressGestureRecognizer(target: self, action: #selector(touched))
    touch.minimumPressDuration = 0
    touch.cancelsTouchesInView = false
    touch.delegate = self
    scroll.addGestureRecognizer(touch)
  }
  override func viewDidAppear(_ animated: Bool) {
    rest = scroll.contentOffset.y
    CADisplayLink(target: self, selector: #selector(sample)).add(to: .main, forMode: .common)
  }
  func gestureRecognizer(_ g: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith o: UIGestureRecognizer) -> Bool { true }
  @objc func touched(_ g: UILongPressGestureRecognizer) {
    let y = g.location(in: nil).y
    switch g.state {
    case .began: start = y; finger = 0; event += "down"
    case .changed: finger = y - start
    default: finger = nil; event += "up"
    }
  }
  @objc func sample() {
    let f = finger.map { String(format: "%.1f", $0) } ?? ""
    let shown = scroll.layer.presentation()?.bounds.origin.y ?? 0
    rows.append(String(format: "%.0f,%@,%.2f,%.2f,%d,%d,%.1f,%@", (CACurrentMediaTime() - began) * 1000, f, rest - scroll.contentOffset.y, rest - shown, refresh.isRefreshing ? 1 : 0, scroll.isTracking ? 1 : 0, scroll.adjustedContentInset.top, event))
    if rows.count % 30 == 0 || !event.isEmpty { save() }
    event = ""
  }
  func save() {
    func tree(_ v: UIView, _ d: Int) -> String { "# " + String(repeating: " ", count: d) + "\(type(of: v)) \(v.frame)\n" + v.subviews.map { tree($0, d + 1) }.joined() }
    let head = "# ios \(UIDevice.current.systemVersion) screen \(UIScreen.main.bounds.size) scroll \(scroll.bounds.height) rest \(rest)\n" + tree(refresh, 0)
    try? (head + rows.joined(separator: "\n")).write(toFile: "/tmp/measure/\(env["NAME"] ?? "x").csv", atomically: true, encoding: .utf8)
  }
}
