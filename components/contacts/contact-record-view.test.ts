import { describe, expect, it } from "vitest"

import {
  isContactRecordReady,
  type ContactRecordPayload,
  type ContactRecordState,
  type ContactRecordViewState,
} from "@/components/contacts/contact-record-types"
import {
  contactRecordSeed,
  failedRecordView,
  loadedRecordView,
  seededRecordView,
  withLandedComments,
} from "@/components/contacts/contact-record-view"
import type { ManageContactCommentList } from "@/components/manage/manage-comment-types"
import type {
  ManageContact,
  ManageContactsPayload,
  ManageContactWriteResult,
} from "@/components/manage/manage-types"

const OWNER_ID = "owner"
const OTHER_PREACHER_ID = "other-preacher"

const contact: ManageContact = {
  id: "contact-1",
  name: "Asha",
  phone: "9000000001",
  age: 21,
  college: "Sample College",
  company: null,
  designation: null,
  year: null,
  address: null,
  rounds: 4,
  source: "college-fest",
  booksRead: ["Book A"],
  notes: "First note",
  initialContact: null,
  lastContactedOn: null,
  dateOfBirth: null,
  photoPath: "folk/asha.png",
  isFavorite: false,
  locationIds: ["location-1"],
  assignedPreacherId: OWNER_ID,
  collectedById: null,
  totalAttendanceCount: 7,
  past60DayAttendanceCount: 2,
  commentCount: 1,
}

const gridPayload: ManageContactsPayload = {
  scope: {
    mode: "preacher",
    role: "Preacher",
    actorUserId: OWNER_ID,
    actorName: "Owner",
    patchOwnerId: OWNER_ID,
    patchOwnerName: "Owner",
    hasPatchScope: true,
    programId: "folk",
    locationIds: ["location-1"],
  },
  locations: [
    { id: "location-1", name: "T. Nagar", status: "Active" },
    { id: "location-2", name: "Adyar", status: "Active" },
  ],
  locationOptions: [{ id: "location-1", name: "T. Nagar", status: "Active" }],
  staffNames: { [OWNER_ID]: "Owner" },
  contacts: [contact],
  booksReadOptions: ["Book A", "Book B"],
}

const recordPayload: ContactRecordPayload = {
  contact,
  locations: gridPayload.locations,
  locationOptions: gridPayload.locationOptions ?? [],
  preacherOptions: [],
  staffNames: gridPayload.staffNames,
  sourceOptions: ["college-fest"],
  booksReadOptions: gridPayload.booksReadOptions,
  history: {
    attendance: [
      {
        id: "attendance-1",
        sessionId: "session-1",
        sessionName: "Sunday",
        sessionDate: null,
        locationName: null,
        recordedAt: null,
      },
    ],
    campaigns: [],
    photoUrl: "https://signed.test/photo",
  },
  comments: null,
  capabilities: { canEdit: true, canComment: true },
}

const written: ManageContactWriteResult = {
  id: contact.id,
  name: contact.name,
  phone: contact.phone,
  college: contact.college,
  company: contact.company,
  rounds: contact.rounds,
  source: contact.source,
  booksRead: contact.booksRead,
  notes: "Edited while the record loaded",
  initialContact: contact.initialContact,
  dateOfBirth: contact.dateOfBirth,
  isFavorite: contact.isFavorite,
  locationIds: contact.locationIds,
  assignedPreacherId: contact.assignedPreacherId,
  collectedById: contact.collectedById,
}

function commentList(...bodies: string[]): ManageContactCommentList {
  return {
    readerUserId: OWNER_ID,
    readerName: "Owner",
    comments: bodies.map((body) => ({
      id: body,
      contactId: contact.id,
      authorUserId: OWNER_ID,
      authorName: "Owner",
      body,
      cellFieldId: null,
      rootCommentId: null,
      editedAt: null,
      resolvedAt: null,
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
      reactions: [],
      isOwn: true,
    })),
  }
}

const seeded = () => seededRecordView(contactRecordSeed(gridPayload, contact))
const loaded = () => loadedRecordView(recordPayload, null)

function readyView(state: ContactRecordState | null): ContactRecordViewState {
  if (!state || !isContactRecordReady(state)) {
    throw new Error("Expected a readable record.")
  }

  return state
}

describe("a record opened on the grid's row", () => {
  it("shows the row's own values at once and waits only for what the row cannot know", () => {
    const view = seeded()

    expect(view.contact).toBe(contact)
    expect(view.resolvers.locationNameById.get("location-1")).toBe("T. Nagar")
    expect(view.resolvers.staffNameById.get(OWNER_ID)).toBe("Owner")
    expect(view.history).toEqual({ status: "loading" })
    expect(view.comments).toEqual({ status: "loading" })
  })

  it("offers the reader's own locations, and every location when none were narrowed", () => {
    expect(seeded().locationOptions.map((location) => location.id)).toEqual(["location-1"])

    const unnarrowed = contactRecordSeed({ ...gridPayload, locationOptions: undefined }, contact)
    expect(unnarrowed.locationOptions).toBe(gridPayload.locations)
  })

  it("offers preachers only to a reader who was sent them", () => {
    const preacherOptions = [{ id: OTHER_PREACHER_ID, name: "Other", role: "Preacher" as const }]

    expect(seeded().preacherOptions).toEqual([])
    expect(
      seededRecordView(contactRecordSeed({ ...gridPayload, preacherOptions }, contact)).preacherOptions,
    ).toBe(preacherOptions)
    expect(loadedRecordView({ ...recordPayload, preacherOptions }, null).preacherOptions).toBe(preacherOptions)
  })

  it("keeps a source the fixed list does not have", () => {
    expect(seeded().sourceOptions).toContain("college-fest")
  })

  it.each([
    ["the reader's own contact", OWNER_ID, OWNER_ID, true],
    ["another preacher's contact", OTHER_PREACHER_ID, OWNER_ID, false],
    ["an unassigned contact", null, OWNER_ID, false],
    ["a reader with no patch", OWNER_ID, null, false],
  ])("decides comments by patch owner: %s", (_case, assignedPreacherId, patchOwnerId, canComment) => {
    const seed = contactRecordSeed(
      { ...gridPayload, scope: { ...gridPayload.scope, patchOwnerId } },
      { ...contact, assignedPreacherId },
    )

    expect(seed.capabilities).toEqual({ canEdit: true, canComment })
    expect(seededRecordView(seed).comments).toEqual(canComment ? { status: "loading" } : null)
  })
})

describe("the server's answer", () => {
  it("completes the record", () => {
    const view = loaded()

    expect(view.history).toEqual({ status: "ready", value: recordPayload.history })
    expect(view.capabilities).toEqual(recordPayload.capabilities)
  })

  it("does not put back a value that was edited while it was on its way", () => {
    const view = loadedRecordView(recordPayload, written)

    expect(view.contact.notes).toBe("Edited while the record loaded")
    // What a write result does not carry still comes from the record.
    expect(view.contact.photoPath).toBe("folk/asha.png")
    expect(view.contact.totalAttendanceCount).toBe(7)
  })

  it("keeps the comments on screen, including one posted before it arrived", () => {
    const onScreen = {
      ...seeded(),
      comments: { status: "ready" as const, value: commentList("first", "just posted") },
    }
    const parked = { status: "ready" as const, value: commentList("first") }

    expect(withLandedComments(loaded(), onScreen, parked).comments).toBe(onScreen.comments)
  })

  it("attaches comments that landed before there was a record to show them on", () => {
    const parked = { status: "ready" as const, value: commentList("first") }

    expect(withLandedComments(loaded(), { status: "loading" }, parked).comments).toBe(parked)
    expect(withLandedComments(loaded(), { status: "loading" }, null).comments).toEqual({
      status: "loading",
    })
  })

  it("drops the comments of a contact the reader may not comment on", () => {
    const readOnly = loadedRecordView(
      { ...recordPayload, capabilities: { canEdit: true, canComment: false } },
      null,
    )
    const parked = { status: "ready" as const, value: commentList("first") }

    expect(withLandedComments(readOnly, seeded(), parked).comments).toBeNull()
  })

  it("never shows one contact's comments on another", () => {
    const other = {
      ...seeded(),
      contact: { ...contact, id: "contact-2" },
      comments: { status: "ready" as const, value: commentList("about someone else") },
    }

    expect(withLandedComments(loaded(), other, null).comments).toEqual({ status: "loading" })
  })
})

describe("a read that fails", () => {
  const refusal = { message: "This record is outside your contact scope.", refused: true }
  const outage = { message: "Unable to read the contact.", refused: false }

  it("is the whole record's error when nothing was on screen yet", () => {
    expect(failedRecordView({ status: "loading" }, outage)).toEqual({
      status: "error",
      message: outage.message,
    })
  })

  it("takes the row away when the server refuses the contact", () => {
    expect(failedRecordView(seeded(), refusal)).toEqual({
      status: "error",
      message: refusal.message,
    })
  })

  it("keeps the row through an outage and says what is missing", () => {
    const view = readyView(failedRecordView(seeded(), outage))

    expect(view.contact).toBe(contact)
    expect(view.history).toMatchObject({
      status: "error",
      message: expect.stringContaining("attendance and campaign history"),
    })
  })

  it("leaves a delivered record alone when the re-read after a rejected write fails", () => {
    const record = loaded()

    expect(failedRecordView(record, outage)).toBe(record)
    expect(failedRecordView(record, refusal)).toBe(record)
  })
})
