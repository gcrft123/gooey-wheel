import AppKit
import CoreText

struct TextSpec: Codable { var id: String; var text: String; var size: Double; var weight: String; var rounded: Bool; var tracking: Double? }
struct Spec: Codable { var symbols: [String]; var symbolWeight: String; var texts: [TextSpec] }

func weight(_ s: String) -> NSFont.Weight {
    switch s { case "regular": return .regular; case "medium": return .medium; case "semibold": return .semibold; case "bold": return .bold; case "heavy": return .heavy; case "black": return .black; default: return .semibold }
}
func bitmap(_ w: Int, _ h: Int) -> CGContext {
    let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.clear(CGRect(x: 0, y: 0, width: w, height: h))
    return ctx
}
func write(_ ctx: CGContext, _ path: String) {
    let rep = NSBitmapImageRep(cgImage: ctx.makeImage()!)
    try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: path))
}

let args = CommandLine.arguments
let spec = try! JSONDecoder().decode(Spec.self, from: Data(contentsOf: URL(fileURLWithPath: args[1])))
let out = args[2]
var manifest: [String: Any] = [:]

// Symbols: white on clear, centered in a square cell.
var symbolInfo: [String: Any] = [:]
let cell = 768
for name in spec.symbols {
    let config = NSImage.SymbolConfiguration(pointSize: 400, weight: weight(spec.symbolWeight))
    guard let image = NSImage(systemSymbolName: name, accessibilityDescription: nil)?.withSymbolConfiguration(config) else {
        FileHandle.standardError.write("missing symbol \(name)\n".data(using: .utf8)!); continue
    }
    let size = image.size
    let scale = min(Double(cell - 48) / size.width, Double(cell - 48) / size.height, 1.0)
    let w = size.width * scale, h = size.height * scale
    let ctx = bitmap(cell, cell)
    let ns = NSGraphicsContext(cgContext: ctx, flipped: false)
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = ns
    let rect = CGRect(x: (Double(cell) - w) / 2, y: (Double(cell) - h) / 2, width: w, height: h)
    image.draw(in: rect)
    ctx.setBlendMode(.sourceIn)
    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    ctx.fill(CGRect(x: 0, y: 0, width: cell, height: cell))
    NSGraphicsContext.restoreGraphicsState()
    let file = "sym_" + name.replacingOccurrences(of: ".", with: "_") + ".png"
    write(ctx, out + "/" + file)
    symbolInfo[name] = ["file": file, "w": w / Double(cell), "h": h / Double(cell)]
}
manifest["symbols"] = symbolInfo

// Texts: every glyph drawn alone in its own cell, with its position in the line recorded.
var textInfo: [String: Any] = [:]
for t in spec.texts {
    var font = NSFont.systemFont(ofSize: t.size, weight: weight(t.weight))
    if t.rounded, let d = font.fontDescriptor.withDesign(.rounded), let f = NSFont(descriptor: d, size: t.size) { font = f }
    var attrs: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: NSColor.white]
    if let tr = t.tracking { attrs[.kern] = tr }
    let line = CTLineCreateWithAttributedString(NSAttributedString(string: t.text, attributes: attrs))
    var ascent: CGFloat = 0, descent: CGFloat = 0, leading: CGFloat = 0
    let width = CTLineGetTypographicBounds(line, &ascent, &descent, &leading)
    let pad = ceil(t.size * 0.18)
    let h = Int(ceil(ascent + descent + 2 * pad))
    struct G { var glyph: CGGlyph; var pos: CGPoint; var adv: CGFloat; var index: Int; var font: CTFont }
    var gs: [G] = []
    for run in CTLineGetGlyphRuns(line) as! [CTRun] {
        let n = CTRunGetGlyphCount(run)
        var glyphs = [CGGlyph](repeating: 0, count: n), pos = [CGPoint](repeating: .zero, count: n), adv = [CGSize](repeating: .zero, count: n), idx = [CFIndex](repeating: 0, count: n)
        CTRunGetGlyphs(run, CFRange(location: 0, length: n), &glyphs)
        CTRunGetPositions(run, CFRange(location: 0, length: n), &pos)
        CTRunGetAdvances(run, CFRange(location: 0, length: n), &adv)
        CTRunGetStringIndices(run, CFRange(location: 0, length: n), &idx)
        let rf = (CTRunGetAttributes(run) as NSDictionary)[kCTFontAttributeName] as! CTFont
        for i in 0..<n { gs.append(G(glyph: glyphs[i], pos: pos[i], adv: adv[i].width, index: idx[i], font: rf)) }
    }
    gs.sort { $0.pos.x < $1.pos.x }
    let total = gs.reduce(pad) { $0 + $1.adv + 2 * pad }
    let ctx = bitmap(Int(ceil(total)) + 2, h)
    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    var x = pad
    var glyphInfo: [[String: Any]] = []
    let chars = Array(t.text.utf16)
    for g in gs {
        var glyph = g.glyph
        var p = CGPoint(x: x, y: descent + pad)
        CTFontDrawGlyphs(g.font, &glyph, &p, 1, ctx)
        let ch = g.index < chars.count ? String(utf16CodeUnits: [chars[g.index]], count: 1) : "?"
        glyphInfo.append(["ch": ch, "cx": Double(x - pad), "cw": Double(g.adv + 2 * pad), "x": Double(g.pos.x), "adv": Double(g.adv)])
        x += g.adv + 2 * pad
    }
    let file = "txt_" + t.id + ".png"
    write(ctx, out + "/" + file)
    textInfo[t.id] = ["file": file, "text": t.text, "size": t.size, "texW": ctx.width, "texH": h, "pad": Double(pad), "ascent": Double(ascent), "descent": Double(descent), "width": width, "capHeight": Double(font.capHeight), "xHeight": Double(font.xHeight), "glyphs": glyphInfo]
}
manifest["texts"] = textInfo
try! JSONSerialization.data(withJSONObject: manifest, options: [.prettyPrinted, .sortedKeys]).write(to: URL(fileURLWithPath: out + "/manifest.json"))
print("ok", symbolInfo.count, "symbols", textInfo.count, "texts")
