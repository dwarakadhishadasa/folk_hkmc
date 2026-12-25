import type { ServerProgramProfile } from "../types"

export const folkProgramProfile = {
  id: "folk",
  envPrefix: "FOLK",
  branding: {
    name: "FOLK Chennai",
    shortName: "FOLK",
    portalLabel: "FOLK Portal",
    publicPath: "/activities/folk",
    primaryColor: "#0F1E54",
    accentColor: "#F98B1C",
    defaultTheme: "dark",
    logoSrc: "/images/folk-logo.jpg",
    logoAlt: "FOLK Chennai Logo",
  },
  modules: {
    publicRegistration: true,
    publicAttendance: true,
    staffContacts: true,
    sessions: true,
    staffInvites: true,
    dialer: true,
  },
} satisfies ServerProgramProfile
