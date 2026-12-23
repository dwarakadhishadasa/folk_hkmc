/** Stores one contact's mark, and answers `false` when it should be tried again. */
type StoreMessageSent = (assignmentId: string, sent: boolean) => Promise<boolean>

async function storeMessageSent(assignmentId: string, sent: boolean): Promise<boolean> {
  try {
    const response = await fetch(`/api/dialer/caller/assignments/${assignmentId}/message`, {
      method: sent ? "POST" : "DELETE",
      // The phone can freeze this page the moment WhatsApp opens.
      keepalive: true,
    })

    // A refusal is final: asking again would only be refused again.
    return response.status < 500
  } catch {
    return false
  }
}

/**
 * Keeps the server in step with "Sent" and "Not sent?".
 *
 * One request at a time for each contact, always for the latest tap, so an undo
 * can never be overtaken by the mark it undoes. What could not be stored waits
 * for `retry`.
 */
export function createMessageSync(store: StoreMessageSent = storeMessageSent) {
  const wanted = new Map<string, boolean>()
  const busy = new Set<string>()

  const send = async (assignmentId: string) => {
    if (busy.has(assignmentId)) {
      return
    }

    busy.add(assignmentId)

    for (let sent = wanted.get(assignmentId); sent !== undefined; sent = wanted.get(assignmentId)) {
      const isStored = await store(assignmentId, sent)

      if (wanted.get(assignmentId) === sent) {
        if (!isStored) {
          break
        }

        wanted.delete(assignmentId)
      }
    }

    busy.delete(assignmentId)
  }

  return {
    set(assignmentId: string, sent: boolean) {
      wanted.set(assignmentId, sent)
      void send(assignmentId)
    },
    retry() {
      for (const assignmentId of [...wanted.keys()]) {
        void send(assignmentId)
      }
    },
  }
}
