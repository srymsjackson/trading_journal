import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

type ThemeId =
  | 'midnight-grid'
  | 'slate-focus'
  | 'amber-tape'
  | 'crimson-book'
  | 'teal-radar'
  | 'graphite-bloom'

interface ThemeDefinition {
  id: ThemeId
  name: string
  description: string
  vars: Record<string, string>
}

interface TradeDefaults {
  defaultAccount: string
  defaultTimeframe: string
}

interface AppSettingsValue {
  themeId: ThemeId
  themes: ThemeDefinition[]
  preferredAccounts: string[]
  tradeDefaults: TradeDefaults
  setThemeId: (themeId: ThemeId) => void
  addPreferredAccount: (label: string) => void
  removePreferredAccount: (label: string) => void
  setDefaultAccount: (label: string) => void
  setDefaultTimeframe: (timeframe: string) => void
  resetSettings: () => void
}

interface StoredAppSettings {
  themeId: ThemeId
  preferredAccounts: string[]
  tradeDefaults: TradeDefaults
}

const STORAGE_KEY = 'pulse-journal-settings'

const themes: ThemeDefinition[] = [
  {
    id: 'midnight-grid',
    name: 'Midnight Grid',
    description: 'Deep blue surfaces with a clean green execution accent.',
    vars: {
      '--background': '#061018',
      '--background-alt': '#0a1721',
      '--surface': 'rgba(11, 25, 37, 0.82)',
      '--surface-strong': 'rgba(14, 32, 46, 0.96)',
      '--border': 'rgba(136, 173, 205, 0.16)',
      '--border-strong': 'rgba(136, 173, 205, 0.32)',
      '--text': '#ebf2f8',
      '--text-muted': '#8ea3b6',
      '--accent': '#44d4a0',
      '--accent-soft': 'rgba(68, 212, 160, 0.16)',
      '--positive': '#44d4a0',
      '--negative': '#ff7c74',
      '--warning': '#f1c75b',
      '--glow-right': 'rgba(68, 212, 160, 0.08)',
      '--glow-left': 'rgba(73, 121, 210, 0.10)',
      '--gradient-top': '#061018',
      '--gradient-mid': '#08131d',
      '--gradient-bottom': '#061018',
      '--chart-grid': 'rgba(136, 173, 205, 0.10)',
      '--tooltip-bg': 'rgba(8, 19, 29, 0.96)',
      '--tooltip-border': 'rgba(136, 173, 205, 0.22)',
    },
  },
  {
    id: 'slate-focus',
    name: 'Slate Focus',
    description: 'Muted slate tones for lower visual noise during review sessions.',
    vars: {
      '--background': '#0a0f14',
      '--background-alt': '#121922',
      '--surface': 'rgba(19, 26, 35, 0.88)',
      '--surface-strong': 'rgba(24, 34, 45, 0.96)',
      '--border': 'rgba(167, 184, 200, 0.14)',
      '--border-strong': 'rgba(167, 184, 200, 0.28)',
      '--text': '#edf1f6',
      '--text-muted': '#94a3b8',
      '--accent': '#6ee7b7',
      '--accent-soft': 'rgba(110, 231, 183, 0.16)',
      '--positive': '#6ee7b7',
      '--negative': '#fb7185',
      '--warning': '#fbbf24',
      '--glow-right': 'rgba(164, 193, 224, 0.06)',
      '--glow-left': 'rgba(74, 222, 128, 0.04)',
      '--gradient-top': '#090d12',
      '--gradient-mid': '#111720',
      '--gradient-bottom': '#0b1016',
      '--chart-grid': 'rgba(167, 184, 200, 0.09)',
      '--tooltip-bg': 'rgba(15, 20, 28, 0.96)',
      '--tooltip-border': 'rgba(167, 184, 200, 0.20)',
    },
  },
  {
    id: 'amber-tape',
    name: 'Amber Tape',
    description: 'Warmer contrast with an amber tape-reading accent.',
    vars: {
      '--background': '#120d08',
      '--background-alt': '#18120b',
      '--surface': 'rgba(30, 22, 14, 0.86)',
      '--surface-strong': 'rgba(36, 27, 17, 0.96)',
      '--border': 'rgba(214, 181, 127, 0.16)',
      '--border-strong': 'rgba(214, 181, 127, 0.30)',
      '--text': '#f6efe7',
      '--text-muted': '#c8b6a0',
      '--accent': '#f4b860',
      '--accent-soft': 'rgba(244, 184, 96, 0.14)',
      '--positive': '#7ce4b1',
      '--negative': '#ff8f7a',
      '--warning': '#f4b860',
      '--glow-right': 'rgba(244, 184, 96, 0.08)',
      '--glow-left': 'rgba(183, 132, 64, 0.10)',
      '--gradient-top': '#120d08',
      '--gradient-mid': '#1a120b',
      '--gradient-bottom': '#0f0a05',
      '--chart-grid': 'rgba(214, 181, 127, 0.10)',
      '--tooltip-bg': 'rgba(25, 18, 11, 0.96)',
      '--tooltip-border': 'rgba(214, 181, 127, 0.22)',
    },
  },
  {
    id: 'crimson-book',
    name: 'Crimson Book',
    description: 'Dark wine tones with a sharp red ledger accent for high-contrast review.',
    vars: {
      '--background': '#13080b',
      '--background-alt': '#1c0d12',
      '--surface': 'rgba(33, 14, 20, 0.84)',
      '--surface-strong': 'rgba(42, 18, 26, 0.96)',
      '--border': 'rgba(232, 141, 158, 0.16)',
      '--border-strong': 'rgba(232, 141, 158, 0.30)',
      '--text': '#f8edf0',
      '--text-muted': '#d0a5af',
      '--accent': '#ff6b81',
      '--accent-soft': 'rgba(255, 107, 129, 0.15)',
      '--positive': '#7ce0a8',
      '--negative': '#ff6b81',
      '--warning': '#ffc36b',
      '--glow-right': 'rgba(255, 107, 129, 0.10)',
      '--glow-left': 'rgba(138, 50, 72, 0.14)',
      '--gradient-top': '#12080a',
      '--gradient-mid': '#1b0d12',
      '--gradient-bottom': '#0e0507',
      '--chart-grid': 'rgba(232, 141, 158, 0.10)',
      '--tooltip-bg': 'rgba(28, 12, 17, 0.96)',
      '--tooltip-border': 'rgba(232, 141, 158, 0.22)',
    },
  },
  {
    id: 'teal-radar',
    name: 'Teal Radar',
    description: 'Cold radar-screen teal with darker aquatic depth and brighter scan accents.',
    vars: {
      '--background': '#031012',
      '--background-alt': '#07191c',
      '--surface': 'rgba(6, 27, 30, 0.84)',
      '--surface-strong': 'rgba(9, 34, 38, 0.96)',
      '--border': 'rgba(89, 214, 210, 0.16)',
      '--border-strong': 'rgba(89, 214, 210, 0.30)',
      '--text': '#e8fbfb',
      '--text-muted': '#8eb8ba',
      '--accent': '#36d8c8',
      '--accent-soft': 'rgba(54, 216, 200, 0.15)',
      '--positive': '#63e6be',
      '--negative': '#ff8a80',
      '--warning': '#f2c66d',
      '--glow-right': 'rgba(54, 216, 200, 0.09)',
      '--glow-left': 'rgba(37, 120, 137, 0.12)',
      '--gradient-top': '#031012',
      '--gradient-mid': '#072024',
      '--gradient-bottom': '#020b0d',
      '--chart-grid': 'rgba(89, 214, 210, 0.10)',
      '--tooltip-bg': 'rgba(7, 24, 27, 0.96)',
      '--tooltip-border': 'rgba(89, 214, 210, 0.22)',
    },
  },
  {
    id: 'graphite-bloom',
    name: 'Graphite Bloom',
    description: 'Near-monochrome graphite with a lilac bloom accent for softer contrast.',
    vars: {
      '--background': '#111114',
      '--background-alt': '#17171c',
      '--surface': 'rgba(26, 26, 33, 0.86)',
      '--surface-strong': 'rgba(33, 33, 42, 0.96)',
      '--border': 'rgba(179, 171, 224, 0.16)',
      '--border-strong': 'rgba(179, 171, 224, 0.30)',
      '--text': '#f1eff8',
      '--text-muted': '#a7a0be',
      '--accent': '#b79cff',
      '--accent-soft': 'rgba(183, 156, 255, 0.14)',
      '--positive': '#79ddb3',
      '--negative': '#ff8c8c',
      '--warning': '#f0c36f',
      '--glow-right': 'rgba(183, 156, 255, 0.08)',
      '--glow-left': 'rgba(91, 88, 116, 0.12)',
      '--gradient-top': '#101015',
      '--gradient-mid': '#181821',
      '--gradient-bottom': '#0d0d12',
      '--chart-grid': 'rgba(179, 171, 224, 0.10)',
      '--tooltip-bg': 'rgba(22, 22, 29, 0.96)',
      '--tooltip-border': 'rgba(179, 171, 224, 0.22)',
    },
  },
]

const defaultSettings: StoredAppSettings = {
  themeId: 'midnight-grid',
  preferredAccounts: ['Main Journal'],
  tradeDefaults: {
    defaultAccount: 'Main Journal',
    defaultTimeframe: '5m',
  },
}

const AppSettingsContext = createContext<AppSettingsValue | undefined>(undefined)

function normalizeAccountLabel(label: string) {
  return label.trim()
}

function readStoredSettings(): StoredAppSettings {
  if (typeof window === 'undefined') {
    return defaultSettings
  }

  const rawValue = window.localStorage.getItem(STORAGE_KEY)
  if (!rawValue) {
    return defaultSettings
  }

  try {
    const parsed = JSON.parse(rawValue) as Partial<StoredAppSettings>
    return {
      themeId:
        parsed.themeId && themes.some((theme) => theme.id === parsed.themeId)
          ? parsed.themeId
          : defaultSettings.themeId,
      preferredAccounts:
        parsed.preferredAccounts?.map(normalizeAccountLabel).filter(Boolean) ??
        defaultSettings.preferredAccounts,
      tradeDefaults: {
        defaultAccount: normalizeAccountLabel(parsed.tradeDefaults?.defaultAccount ?? defaultSettings.tradeDefaults.defaultAccount),
        defaultTimeframe: (parsed.tradeDefaults?.defaultTimeframe ?? defaultSettings.tradeDefaults.defaultTimeframe).trim() || defaultSettings.tradeDefaults.defaultTimeframe,
      },
    }
  } catch {
    return defaultSettings
  }
}

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<StoredAppSettings>(() => readStoredSettings())

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  }, [settings])

  useEffect(() => {
    const theme = themes.find((item) => item.id === settings.themeId) ?? themes[0]

    for (const [name, value] of Object.entries(theme.vars)) {
      document.documentElement.style.setProperty(name, value)
    }
  }, [settings.themeId])

  const value = useMemo<AppSettingsValue>(() => {
    return {
      themeId: settings.themeId,
      themes,
      preferredAccounts: settings.preferredAccounts,
      tradeDefaults: settings.tradeDefaults,
      setThemeId(themeId) {
        setSettings((current) => ({ ...current, themeId }))
      },
      addPreferredAccount(label) {
        const normalized = normalizeAccountLabel(label)
        if (!normalized) {
          return
        }

        setSettings((current) => {
          if (
            current.preferredAccounts.some(
              (account) => account.toLowerCase() === normalized.toLowerCase(),
            )
          ) {
            return current
          }

          return {
            ...current,
            preferredAccounts: [...current.preferredAccounts, normalized],
          }
        })
      },
      removePreferredAccount(label) {
        setSettings((current) => {
          const nextAccounts = current.preferredAccounts.filter((account) => account !== label)
          const nextDefaultAccount =
            current.tradeDefaults.defaultAccount === label
              ? nextAccounts[0] ?? ''
              : current.tradeDefaults.defaultAccount

          return {
            ...current,
            preferredAccounts: nextAccounts,
            tradeDefaults: {
              ...current.tradeDefaults,
              defaultAccount: nextDefaultAccount,
            },
          }
        })
      },
      setDefaultAccount(label) {
        const normalized = normalizeAccountLabel(label)

        setSettings((current) => {
          const nextAccounts = normalized
            ? current.preferredAccounts.some(
                (account) => account.toLowerCase() === normalized.toLowerCase(),
              )
              ? current.preferredAccounts
              : [...current.preferredAccounts, normalized]
            : current.preferredAccounts

          return {
            ...current,
            preferredAccounts: nextAccounts,
            tradeDefaults: {
              ...current.tradeDefaults,
              defaultAccount: normalized,
            },
          }
        })
      },
      setDefaultTimeframe(timeframe) {
        setSettings((current) => ({
          ...current,
          tradeDefaults: {
            ...current.tradeDefaults,
            defaultTimeframe: timeframe.trim() || defaultSettings.tradeDefaults.defaultTimeframe,
          },
        }))
      },
      resetSettings() {
        setSettings(defaultSettings)
      },
    }
  }, [settings])

  return <AppSettingsContext.Provider value={value}>{children}</AppSettingsContext.Provider>
}

export function useAppSettings() {
  const context = useContext(AppSettingsContext)

  if (!context) {
    throw new Error('useAppSettings must be used inside AppSettingsProvider.')
  }

  return context
}