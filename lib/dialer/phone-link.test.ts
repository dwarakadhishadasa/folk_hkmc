import { describe, expect, it } from "vitest"

import { androidDialIntent, callHref, dialDigits, telHref } from "./phone-link"

const ANDROID_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36"

describe("dialDigits", () => {
  it("keeps digits, a leading +, and dial control characters", () => {
    expect(dialDigits("+91 (97890) 57101")).toBe("+919789057101")
  })
})

describe("telHref", () => {
  it("is the plain tel URI", () => {
    expect(telHref("+91 97890 57101")).toBe("tel:+919789057101")
  })
})

describe("androidDialIntent", () => {
  it("carries the number in the data URI before #Intent", () => {
    expect(androidDialIntent("+91 97890 57101", ANDROID_UA)).toBe(
      "intent:+919789057101#Intent;action=android.intent.action.DIAL;scheme=tel;end",
    )
  })

  it("does not put a data= key in the fragment", () => {
    // `data=` is not in the intent-URI grammar; Android treats it as an extra
    // and rejects the whole URI, so the dialer never opens.
    expect(androidDialIntent("+91 97890 57101", ANDROID_UA)).not.toContain("data=")
  })

  it("is null off Android", () => {
    expect(androidDialIntent("+91 97890 57101", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5)")).toBeNull()
  })

  it("is null when the number has nothing to dial", () => {
    expect(androidDialIntent("not a number", ANDROID_UA)).toBeNull()
  })
})

describe("callHref", () => {
  it("uses ACTION_DIAL on Android so an ACTION_VIEW handler cannot claim the call", () => {
    expect(callHref("+91 97890 57101", ANDROID_UA)).toContain("action=android.intent.action.DIAL")
  })

  it("falls back to tel: everywhere else", () => {
    expect(callHref("+91 97890 57101", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)")).toBe(
      "tel:+919789057101",
    )
  })
})
