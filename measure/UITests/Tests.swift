import XCTest

final class Tests: XCTestCase {
  func pull(_ name: String, height: Double, nav: Bool = false, travel: Double, speed: Double, hold: Double = 0.3) {
    let app = XCUIApplication()
    app.launchEnvironment = ["NAME": name, "HEIGHT": "\(height)", "NAV": nav ? "1" : "0"]
    app.launch()
    Thread.sleep(forTimeInterval: 1)
    let y = nav ? 130.0 : height > 0 ? 80 : 70
    let at = { (dy: Double) in app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: 200, dy: y + dy)) }
    at(0).press(forDuration: 0.05, thenDragTo: at(travel), withVelocity: XCUIGestureVelocity(speed), thenHoldForDuration: hold)
    Thread.sleep(forTimeInterval: 6)
    app.terminate()
  }
  func testHeights() {
    for h in [334.0, 400, 542, 700] { pull("h\(Int(h))", height: h, travel: min(h * 0.85, 700), speed: 200) }
    pull("full", height: 0, travel: 720, speed: 200)
    pull("nav", height: 0, nav: true, travel: 660, speed: 200)
  }
  func testSpeedsAndSettling() {
    for v in [80.0, 500, 1200] { pull("full-v\(Int(v))", height: 0, travel: v == 80 ? 420 : 720, speed: v) }
    pull("full-short", height: 0, travel: 100, speed: 200)
    pull("full-again", height: 0, travel: 720, speed: 200)
  }
}
