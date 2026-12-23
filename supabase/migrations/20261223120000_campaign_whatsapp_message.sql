-- The campaign's WhatsApp message, and who it was marked as sent to.
--
-- A campaign may carry one pre-written message. The caller sends it from their
-- own WhatsApp, beside Call, so nothing here talks to WhatsApp: the first
-- column is wording, the second is what the caller's tap told FOLK.
--
-- `dialer_campaigns.whatsapp_message` NULL means the campaign has no message
-- and its callers see Call alone. The form stops at 1,000 characters; the check
-- holds every other writer to the same limit.
--
-- `dialer_assignments.whatsapp_sent_at` is when that campaign's message was
-- last marked as sent to that contact. NULL means it was not, or the mark was
-- taken back. It is not a call: `status`, attempts and call logs never move
-- because of it, so a messaged contact stays queued until an outcome is saved.
-- Reassignment moves the row, so the mark follows the contact and does not say
-- which caller sent the message.
--
-- Additive and re-runnable. Both columns sit under their tables' existing
-- SELECT policies and grants, so no browser role can write them. The running
-- application ignores them, which is why this goes first: the code that uses
-- them reads both on every campaign and caller screen.

ALTER TABLE public.dialer_campaigns
  ADD COLUMN IF NOT EXISTS whatsapp_message TEXT;

ALTER TABLE public.dialer_campaigns
  DROP CONSTRAINT IF EXISTS dialer_campaigns_whatsapp_message_length;

ALTER TABLE public.dialer_campaigns
  ADD CONSTRAINT dialer_campaigns_whatsapp_message_length
  CHECK (whatsapp_message IS NULL OR char_length(whatsapp_message) BETWEEN 1 AND 1000);

ALTER TABLE public.dialer_assignments
  ADD COLUMN IF NOT EXISTS whatsapp_sent_at TIMESTAMPTZ;

NOTIFY pgrst, 'reload schema';
