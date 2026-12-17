import Cocoa
import WebKit
class Desktop: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate {
 let root = Bundle.main.bundleURL.deletingLastPathComponent()
 let address = URL(string: "http://127.0.0.1:3147")!
 let window = NSWindow(contentRect: NSRect(x:0,y:0,width:1350,height:860),styleMask:[.titled,.closable,.miniaturizable,.resizable],backing:.buffered,defer:false)
 let web = WKWebView()
 var process: Process?
 func applicationDidFinishLaunching(_ notification:Notification) {
    let menu = NSMenu()
    let appMenu = NSMenu()
    menu.addItem(withTitle:"Continuum",action:nil,keyEquivalent:"").submenu=appMenu
    appMenu.addItem(withTitle:"Hide Continuum",action:#selector(NSApplication.hide(_:)),keyEquivalent:"h")
    appMenu.addItem(withTitle:"Quit Continuum",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
    let edit=NSMenu(title:"Edit")
    menu.addItem(withTitle:"Edit",action:nil,keyEquivalent:"").submenu=edit
    for (name,key,action) in [("Undo","z","undo:"),("Cut","x","cut:"),("Copy","c","copy:"),("Paste","v","paste:"),("Select All","a","selectAll:")] {
       edit.addItem(withTitle:name,action:NSSelectorFromString(action),keyEquivalent:key)
    }
    NSApp.mainMenu=menu
    window.title="Continuum"
    window.minSize=NSSize(width:960,height:640)
    window.isReleasedWhenClosed=false
    window.center()
    window.contentView=web
    window.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps:true)
    web.navigationDelegate=self
    web.uiDelegate=self
    web.loadHTMLString("<body style='font:16px system-ui;padding:48px'>Opening Continuum…</body>",baseURL:nil)
    check(0)
 }
 func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
    let panel = NSOpenPanel()
    panel.allowsMultipleSelection = false
    panel.canChooseDirectories = false
    panel.beginSheetModal(for: window) { response in
       completionHandler(response == .OK ? panel.urls : nil)
    }
 }
 func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    if navigationAction.navigationType == .linkActivated, let url = navigationAction.request.url, url.scheme == "https" {
      NSWorkspace.shared.open(url)
      decisionHandler(.cancel)
      return
    }
    decisionHandler(.allow)
 }
 func check(_ attempt:Int) {
    var request=URLRequest(url:address.appendingPathComponent("health"))
    request.timeoutInterval=1
    request.cachePolicy = .reloadIgnoringLocalCacheData
    URLSession.shared.dataTask(with:request){data,_,_ in
       DispatchQueue.main.async {
          if let data=data,String(decoding:data,as:UTF8.self)=="continuum-ready" {
             self.web.load(URLRequest(url:self.address))
             return
          }
          if attempt==0 {
             let task=Process()
             task.currentDirectoryURL=self.root
             task.executableURL=URL(fileURLWithPath:"/opt/homebrew/bin/node")
             task.arguments=["scripts/start.mjs"]
             let log=self.root.appendingPathComponent(".server.log")
             FileManager.default.createFile(atPath:log.path,contents:nil)
             let handle=try? FileHandle(forWritingTo:log)
             task.standardOutput=handle
             task.standardError=handle
             do {try task.run();self.process=task} catch {self.failed();return}
          }
          if attempt>100 {self.failed();return}
          DispatchQueue.main.asyncAfter(deadline:.now()+0.25){self.check(attempt+1)}
       }
    }.resume()
 }
 func failed(){
    web.loadHTMLString("<body style='font:16px system-ui;padding:48px'>Could not start Continuum. Check .server.log beside the app, then quit and reopen.</body>",baseURL:nil)
 }
 func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool{
   window.makeKeyAndOrderFront(nil)
   if process?.isRunning == false {check(0)}
   return true
 }
 func applicationWillTerminate(_ notification:Notification){
    if let task=process,task.isRunning {task.terminate()}
 }
}
let application=NSApplication.shared
let desktop=Desktop()
application.delegate=desktop
application.setActivationPolicy(.regular)
application.run()
