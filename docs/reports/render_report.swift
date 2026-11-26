import AppKit
import PDFKit

// Render every PDF page and extract text using the macOS PDF runtime.
let args = CommandLine.arguments
guard args.count == 3, let pdf = PDFDocument(url: URL(fileURLWithPath: args[1])) else {
    fatalError("Usage: render_report.swift input.pdf output-directory")
}
let output = URL(fileURLWithPath: args[2], isDirectory: true)
try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
var text = ""
for index in 0..<pdf.pageCount {
    guard let page = pdf.page(at: index) else { fatalError("Missing page") }
    let bounds = page.bounds(for: .mediaBox)
    let image = page.thumbnail(of: NSSize(width: bounds.width * 1.65, height: bounds.height * 1.65), for: .mediaBox)
    guard let tiff = image.tiffRepresentation,
          let bitmap = NSBitmapImageRep(data: tiff),
          let png = bitmap.representation(using: .png, properties: [:]) else { fatalError("Render failed") }
    try png.write(to: output.appendingPathComponent("page-\(index+1).png"))
    let content = page.string ?? ""
    text += "PAGE \(index+1)\n\(content)\n\n"
    print("Page \(index+1): \(content.count) characters")
}
try text.write(to: output.appendingPathComponent("report-text.txt"), atomically: true, encoding: .utf8)
print("Total pages: \(pdf.pageCount)")
