/**
 * What was chosen on the phone, kept on that phone until it is used.
 *
 * A phone browser throws a page away whenever it needs the room, and choosing
 * sixty contacts between two calls takes longer than that. So the picks are
 * written as they are made and read back when the campaign is opened again. Only
 * ids are kept, for one signed-in person and one campaign, and they are deleted
 * as soon as the contacts have been shared out.
 */

/** Long enough for a campaign put aside over a week, short enough not to surprise anyone. */
const KEPT_FOR_MS = 14 * 24 * 60 * 60 * 1000

const KEY_PREFIX = "hkmc.campaigns.picks."

export const DEFAULT_SHARE = 2
export const MIN_SHARE = 1
export const MAX_SHARE = 10

export interface CallerChoice {
  userId: string
  /** How big a part of the contacts this caller takes, against the other callers. */
  share: number
}

export interface CampaignPicks {
  contactIds: string[]
  callers: CallerChoice[]
  /** Whether the shares count. Off means everyone gets the same number. */
  uneven: boolean
}

export const NO_PICKS: CampaignPicks = { contactIds: [], callers: [], uneven: false }

type PicksStore = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">

export function picksKey(userId: string, campaignId: string): string {
  return `${KEY_PREFIX}${userId}.${campaignId}`
}

function isShare(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= MIN_SHARE && value <= MAX_SHARE
}

/** Reads what was kept; `null` for anything else, too old included. */
export function parsePicks(raw: string | null, now: number): CampaignPicks | null {
  if (!raw) {
    return null
  }

  try {
    const kept = JSON.parse(raw) as {
      contactIds?: unknown
      callers?: unknown
      uneven?: unknown
      savedAt?: unknown
    } | null

    if (
      !kept ||
      typeof kept.savedAt !== "number" ||
      now - kept.savedAt > KEPT_FOR_MS ||
      !Array.isArray(kept.contactIds) ||
      !Array.isArray(kept.callers)
    ) {
      return null
    }

    return {
      contactIds: kept.contactIds.filter((id): id is string => typeof id === "string"),
      callers: (kept.callers as ({ userId?: unknown; share?: unknown } | null)[]).flatMap((caller) =>
        typeof caller?.userId === "string"
          ? [{ userId: caller.userId, share: isShare(caller.share) ? caller.share : DEFAULT_SHARE }]
          : [],
      ),
      uneven: kept.uneven === true,
    }
  } catch {
    return null
  }
}

/** The picks that still mean something: contacts and callers this campaign can use today. */
export function usablePicks(
  picks: CampaignPicks,
  contactIds: ReadonlySet<string>,
  callerIds: ReadonlySet<string>,
): CampaignPicks {
  return {
    ...picks,
    contactIds: picks.contactIds.filter((id) => contactIds.has(id)),
    callers: picks.callers.filter((caller) => callerIds.has(caller.userId)),
  }
}

/** Private browsing and a full disk both refuse storage; the picks then last only as long as the page. */
function browserStore(): PicksStore | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function readPicks(key: string, store = browserStore(), now = Date.now()): CampaignPicks | null {
  try {
    return parsePicks(store?.getItem(key) ?? null, now)
  } catch {
    return null
  }
}

/** Keeps the picks, or forgets them when there is nothing left to keep. */
export function keepPicks(key: string, picks: CampaignPicks, store = browserStore(), now = Date.now()): void {
  try {
    if (picks.contactIds.length === 0 && picks.callers.length === 0) {
      store?.removeItem(key)
    } else {
      store?.setItem(key, JSON.stringify({ ...picks, savedAt: now }))
    }
  } catch {
    // Nothing to do: the choice on screen is unaffected.
  }
}

/** Clears out what was kept for campaigns nobody came back to. */
export function forgetOldPicks(store = browserStore(), now = Date.now()): void {
  try {
    const keys = Array.from({ length: store?.length ?? 0 }, (_, index) => store?.key(index) ?? "")

    for (const key of keys) {
      if (key.startsWith(KEY_PREFIX) && !readPicks(key, store, now)) {
        store?.removeItem(key)
      }
    }
  } catch {
    // Old picks are only untidy, never wrong: reading one checks its age again.
  }
}
