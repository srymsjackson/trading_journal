import { getSupabaseClient } from './supabase'

export type MarketType = 'futures' | 'forex' | 'generic'

export type AssetType = 'stock' | 'etf' | 'forex' | 'futures' | 'crypto' | 'option' | 'index' | 'cfd' | 'other'

export type ContractType =
  | 'index-future'
  | 'micro-index-future'
  | 'energy-future'
  | 'micro-energy-future'
  | 'metal-future'
  | 'micro-metal-future'
  | 'forex-major'
  | 'forex-minor'
  | 'crypto-spot'
  | 'equity'
  | 'fund'
  | 'generic'

export type QuantityMode = 'integer-contracts' | 'decimal-lots' | 'decimal-units' | 'integer-shares'

interface BaseInstrument {
  symbol: string
  name: string
  contractType: ContractType
  marketType: MarketType
  aliases?: string[]
  quantityMode: QuantityMode
}

export interface FuturesInstrument extends BaseInstrument {
  marketType: 'futures'
  tickSize: number
  tickValue: number
  pointValue: number
}

export interface ForexInstrument extends BaseInstrument {
  marketType: 'forex'
  pipSize: number
  standardLotSize: number
  baseCurrency: string
  quoteCurrency: string
}

export interface GenericInstrument extends BaseInstrument {
  marketType: 'generic'
  assetType: AssetType
  tickSize: number
  tickValue: number
  contractMultiplier: number
  quoteCurrency: string
}

export type TradeInstrument = FuturesInstrument | ForexInstrument | GenericInstrument

interface InstrumentLookupRow {
  instrument_id: string
  canonical_symbol: string
  lookup_symbol: string
  match_source: 'symbol' | 'full_symbol' | 'alias'
  exchange: string | null
  asset_type: AssetType
  price_scale: number
  tick_size: number
  value_per_tick: number
  contract_multiplier: number
  quote_currency: string
  is_active: boolean
}

const futuresInstruments: FuturesInstrument[] = [
  {
    symbol: 'MES',
    name: 'Micro E-mini S&P 500',
    tickSize: 0.25,
    tickValue: 1.25,
    pointValue: 5,
    contractType: 'micro-index-future',
    marketType: 'futures',
    quantityMode: 'integer-contracts',
    aliases: ['MES'],
  },
  {
    symbol: 'MNQ',
    name: 'Micro E-mini Nasdaq-100',
    tickSize: 0.25,
    tickValue: 0.5,
    pointValue: 2,
    contractType: 'micro-index-future',
    marketType: 'futures',
    quantityMode: 'integer-contracts',
    aliases: ['MNQ'],
  },
  {
    symbol: 'ES',
    name: 'E-mini S&P 500',
    tickSize: 0.25,
    tickValue: 12.5,
    pointValue: 50,
    contractType: 'index-future',
    marketType: 'futures',
    quantityMode: 'integer-contracts',
    aliases: ['ES', 'SP'],
  },
  {
    symbol: 'NQ',
    name: 'E-mini Nasdaq-100',
    tickSize: 0.25,
    tickValue: 5,
    pointValue: 20,
    contractType: 'index-future',
    marketType: 'futures',
    quantityMode: 'integer-contracts',
    aliases: ['NQ'],
  },
  {
    symbol: 'MYM',
    name: 'Micro E-mini Dow',
    tickSize: 1,
    tickValue: 0.5,
    pointValue: 0.5,
    contractType: 'micro-index-future',
    marketType: 'futures',
    quantityMode: 'integer-contracts',
    aliases: ['MYM'],
  },
  {
    symbol: 'YM',
    name: 'E-mini Dow',
    tickSize: 1,
    tickValue: 5,
    pointValue: 5,
    contractType: 'index-future',
    marketType: 'futures',
    quantityMode: 'integer-contracts',
    aliases: ['YM', 'DJ'],
  },
  {
    symbol: 'M2K',
    name: 'Micro E-mini Russell 2000',
    tickSize: 0.1,
    tickValue: 0.5,
    pointValue: 5,
    contractType: 'micro-index-future',
    marketType: 'futures',
    quantityMode: 'integer-contracts',
    aliases: ['M2K'],
  },
  {
    symbol: 'RTY',
    name: 'E-mini Russell 2000',
    tickSize: 0.1,
    tickValue: 5,
    pointValue: 50,
    contractType: 'index-future',
    marketType: 'futures',
    quantityMode: 'integer-contracts',
    aliases: ['RTY', 'TF'],
  },
  {
    symbol: 'MCL',
    name: 'Micro WTI Crude Oil',
    tickSize: 0.01,
    tickValue: 1,
    pointValue: 100,
    contractType: 'micro-energy-future',
    marketType: 'futures',
    quantityMode: 'integer-contracts',
    aliases: ['MCL'],
  },
  {
    symbol: 'CL',
    name: 'WTI Crude Oil',
    tickSize: 0.01,
    tickValue: 10,
    pointValue: 1000,
    contractType: 'energy-future',
    marketType: 'futures',
    quantityMode: 'integer-contracts',
    aliases: ['CL'],
  },
  {
    symbol: 'MGC',
    name: 'Micro Gold',
    tickSize: 0.1,
    tickValue: 1,
    pointValue: 10,
    contractType: 'micro-metal-future',
    marketType: 'futures',
    quantityMode: 'integer-contracts',
    aliases: ['MGC'],
  },
  {
    symbol: 'GC',
    name: 'Gold',
    tickSize: 0.1,
    tickValue: 10,
    pointValue: 100,
    contractType: 'metal-future',
    marketType: 'futures',
    quantityMode: 'integer-contracts',
    aliases: ['GC'],
  },
]

const forexInstruments: ForexInstrument[] = [
  {
    symbol: 'EURUSD',
    name: 'Euro / US Dollar',
    pipSize: 0.0001,
    standardLotSize: 100000,
    baseCurrency: 'EUR',
    quoteCurrency: 'USD',
    contractType: 'forex-major',
    marketType: 'forex',
    quantityMode: 'decimal-lots',
    aliases: ['EURUSD', 'EUR/USD'],
  },
  {
    symbol: 'GBPUSD',
    name: 'British Pound / US Dollar',
    pipSize: 0.0001,
    standardLotSize: 100000,
    baseCurrency: 'GBP',
    quoteCurrency: 'USD',
    contractType: 'forex-major',
    marketType: 'forex',
    quantityMode: 'decimal-lots',
    aliases: ['GBPUSD', 'GBP/USD'],
  },
  {
    symbol: 'AUDUSD',
    name: 'Australian Dollar / US Dollar',
    pipSize: 0.0001,
    standardLotSize: 100000,
    baseCurrency: 'AUD',
    quoteCurrency: 'USD',
    contractType: 'forex-major',
    marketType: 'forex',
    quantityMode: 'decimal-lots',
    aliases: ['AUDUSD', 'AUD/USD'],
  },
  {
    symbol: 'NZDUSD',
    name: 'New Zealand Dollar / US Dollar',
    pipSize: 0.0001,
    standardLotSize: 100000,
    baseCurrency: 'NZD',
    quoteCurrency: 'USD',
    contractType: 'forex-major',
    marketType: 'forex',
    quantityMode: 'decimal-lots',
    aliases: ['NZDUSD', 'NZD/USD'],
  },
  {
    symbol: 'USDJPY',
    name: 'US Dollar / Japanese Yen',
    pipSize: 0.01,
    standardLotSize: 100000,
    baseCurrency: 'USD',
    quoteCurrency: 'JPY',
    contractType: 'forex-major',
    marketType: 'forex',
    quantityMode: 'decimal-lots',
    aliases: ['USDJPY', 'USD/JPY'],
  },
  {
    symbol: 'USDCHF',
    name: 'US Dollar / Swiss Franc',
    pipSize: 0.0001,
    standardLotSize: 100000,
    baseCurrency: 'USD',
    quoteCurrency: 'CHF',
    contractType: 'forex-major',
    marketType: 'forex',
    quantityMode: 'decimal-lots',
    aliases: ['USDCHF', 'USD/CHF'],
  },
  {
    symbol: 'USDCAD',
    name: 'US Dollar / Canadian Dollar',
    pipSize: 0.0001,
    standardLotSize: 100000,
    baseCurrency: 'USD',
    quoteCurrency: 'CAD',
    contractType: 'forex-major',
    marketType: 'forex',
    quantityMode: 'decimal-lots',
    aliases: ['USDCAD', 'USD/CAD'],
  },
]

export const supportedInstruments: TradeInstrument[] = [
  ...futuresInstruments,
  ...forexInstruments,
]

const staticAliasMap = new Map<string, TradeInstrument>()
const staticInstrumentMap = new Map<string, TradeInstrument>()
const runtimeAliasMap = new Map<string, TradeInstrument>()
const runtimeInstrumentMap = new Map<string, TradeInstrument>()

let runtimeLookupRows: InstrumentLookupRow[] = []
let instrumentRegistryLoadPromise: Promise<number> | null = null

function normalizeInstrumentLookupKey(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, '')
}

function cleanSymbol(symbol: string) {
  return normalizeInstrumentLookupKey(symbol).replace(/[^A-Z0-9:/.!_-]/g, '')
}

function toComparableKey(symbol: string) {
  return symbol.replace(/[/:.]/g, '')
}

function buildLookupVariants(value: string) {
  const cleaned = cleanSymbol(value)
  const comparable = toComparableKey(cleaned)

  return cleaned === comparable ? [cleaned] : [cleaned, comparable]
}

function registerLookupKeys(map: Map<string, TradeInstrument>, value: string, instrument: TradeInstrument) {
  for (const variant of buildLookupVariants(value)) {
    map.set(variant, instrument)
  }
}

function getInstrumentName(symbol: string, exchange: string | null, assetType: AssetType) {
  if (exchange) {
    return `${exchange} ${symbol}`
  }

  if (assetType === 'crypto') {
    return `${symbol} Spot`
  }

  return symbol
}

function getGenericContractType(assetType: AssetType): ContractType {
  if (assetType === 'crypto') {
    return 'crypto-spot'
  }

  if (assetType === 'stock') {
    return 'equity'
  }

  if (assetType === 'etf') {
    return 'fund'
  }

  return 'generic'
}

function getQuantityMode(assetType: AssetType) {
  if (assetType === 'futures') {
    return 'integer-contracts' as const
  }

  if (assetType === 'stock' || assetType === 'etf') {
    return 'integer-shares' as const
  }

  return 'decimal-units' as const
}

function createRuntimeInstrument(row: InstrumentLookupRow): TradeInstrument {
  if (row.asset_type === 'futures') {
    return {
      symbol: row.canonical_symbol,
      name: getInstrumentName(row.canonical_symbol, row.exchange, row.asset_type),
      tickSize: Number(row.tick_size),
      tickValue: Number(row.value_per_tick),
      pointValue: Number(row.value_per_tick) / Number(row.tick_size),
      contractType: 'generic',
      marketType: 'futures',
      quantityMode: 'integer-contracts',
      aliases: [],
    }
  }

  return {
    symbol: row.canonical_symbol,
    name: getInstrumentName(row.canonical_symbol, row.exchange, row.asset_type),
    assetType: row.asset_type,
    tickSize: Number(row.tick_size),
    tickValue: Number(row.value_per_tick),
    contractMultiplier: Number(row.contract_multiplier),
    quoteCurrency: row.quote_currency,
    contractType: getGenericContractType(row.asset_type),
    marketType: 'generic',
    quantityMode: getQuantityMode(row.asset_type),
    aliases: [],
  }
}

function rebuildRuntimeRegistry() {
  runtimeAliasMap.clear()
  runtimeInstrumentMap.clear()

  const groupedRows = new Map<string, InstrumentLookupRow[]>()

  for (const row of runtimeLookupRows) {
    const current = groupedRows.get(row.instrument_id) ?? []
    current.push(row)
    groupedRows.set(row.instrument_id, current)
  }

  for (const group of groupedRows.values()) {
    const symbolRow = group.find((row) => row.match_source === 'symbol') ?? group[0]
    const staticInstrument = staticInstrumentMap.get(symbolRow.canonical_symbol)
    const instrument = staticInstrument ?? createRuntimeInstrument(symbolRow)
    runtimeInstrumentMap.set(symbolRow.canonical_symbol, instrument)

    for (const row of group) {
      registerLookupKeys(runtimeAliasMap, row.lookup_symbol, instrument)
    }

    registerLookupKeys(runtimeAliasMap, symbolRow.canonical_symbol, instrument)
  }
}

export function registerRuntimeInstrumentLookupRows(rows: InstrumentLookupRow[]) {
  runtimeLookupRows = rows.filter((row) => row.is_active)
  rebuildRuntimeRegistry()
}

export function resetRuntimeInstrumentRegistry() {
  runtimeLookupRows = []
  runtimeAliasMap.clear()
  runtimeInstrumentMap.clear()
  instrumentRegistryLoadPromise = null
}

for (const instrument of supportedInstruments) {
  staticInstrumentMap.set(instrument.symbol, instrument)
  registerLookupKeys(staticAliasMap, instrument.symbol, instrument)

  for (const alias of instrument.aliases ?? []) {
    registerLookupKeys(staticAliasMap, alias, instrument)
  }
}

function resolveMappedInstrument(key: string) {
  return runtimeAliasMap.get(key) ?? staticAliasMap.get(key) ?? null
}

export function normalizeInstrumentSymbol(symbol: string) {
  const cleaned = cleanSymbol(symbol)
  const comparable = toComparableKey(cleaned)
  const directInstrument = resolveMappedInstrument(cleaned) ?? resolveMappedInstrument(comparable)

  if (directInstrument) {
    return directInstrument.symbol
  }

  const futuresContinuousMatch = comparable.match(/^([A-Z]{1,4})1!$/)
  if (futuresContinuousMatch) {
    const baseSymbol = futuresContinuousMatch[1]
    const instrument = resolveMappedInstrument(baseSymbol)

    if (instrument?.marketType === 'futures') {
      return instrument.symbol
    }
  }

  const futuresContractMatch = comparable.match(/^([A-Z]{1,4})([FGHJKMNQUVXZ])(\d{1,4})$/)
  if (futuresContractMatch) {
    const baseSymbol = futuresContractMatch[1]
    const instrument = resolveMappedInstrument(baseSymbol)

    if (instrument?.marketType === 'futures') {
      return instrument.symbol
    }
  }

  const forexSuffixMatch = comparable.match(/^([A-Z]{6})([A-Z])$/)
  if (forexSuffixMatch) {
    const baseSymbol = forexSuffixMatch[1]
    const instrument = resolveMappedInstrument(baseSymbol)

    if (instrument?.marketType === 'forex') {
      return instrument.symbol
    }
  }

  return comparable
}

export function getTradeInstrument(symbol: string) {
  const normalizedSymbol = normalizeInstrumentSymbol(symbol)
  const instrument = runtimeInstrumentMap.get(normalizedSymbol)
    ?? staticInstrumentMap.get(normalizedSymbol)
    ?? resolveMappedInstrument(cleanSymbol(symbol))
    ?? resolveMappedInstrument(normalizedSymbol)
    ?? null

  return {
    normalizedSymbol,
    instrument,
  }
}

export async function loadSupabaseInstrumentRegistry(force = false) {
  if (!force && instrumentRegistryLoadPromise) {
    return instrumentRegistryLoadPromise
  }

  const supabase = getSupabaseClient()
  if (!supabase) {
    return 0
  }

  instrumentRegistryLoadPromise = (async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession()

    if (!session) {
      return 0
    }

    const { data, error } = await supabase
      .from('instrument_lookup')
      .select('instrument_id, canonical_symbol, lookup_symbol, match_source, exchange, asset_type, price_scale, tick_size, value_per_tick, contract_multiplier, quote_currency, is_active')
      .eq('is_active', true)

    if (error) {
      throw error
    }

    registerRuntimeInstrumentLookupRows((data ?? []) as InstrumentLookupRow[])
    return data?.length ?? 0
  })()

  try {
    return await instrumentRegistryLoadPromise
  } finally {
    instrumentRegistryLoadPromise = null
  }
}

export function getQuantityLabel(instrument: TradeInstrument | null) {
  if (!instrument) {
    return 'Size'
  }

  if (instrument.quantityMode === 'decimal-lots') {
    return 'Lots'
  }

  if (instrument.quantityMode === 'integer-shares') {
    return 'Shares'
  }

  if (instrument.quantityMode === 'integer-contracts') {
    return 'Contracts'
  }

  return 'Units'
}
