export const genericOrderHistoryFixture = `Timestamp,Symbol,Side,Quantity,Price,Type,Status,Fee,Account,Description
2026-03-12 09:30:01,MES,Buy,1,5120.25,Market,Filled,1.20,Eval-01,Entry fill
2026-03-12 09:31:10,MES,Sell,1,5124.25,Limit,Filled,1.20,Eval-01,Take profit
2026-03-12 09:40:00,,Deposit,,,Balance,Completed,0.00,Eval-01,Cash deposit
2026-03-12 10:05:00,MNQ,Sell,2,18122.50,Market,Filled,1.50,Eval-01,Short entry
2026-03-12 10:07:00,MNQ,Buy,1,18112.50,Limit,Filled,0.75,Eval-01,Partial cover
2026-03-12 10:09:00,MNQ,Buy,1,18108.50,Stop,Filled,0.75,Eval-01,Stop fill
2026-03-12 10:20:00,MES,Buy,1,5128.00,Market,Filled,1.20,Eval-01,Duplicate candidate
2026-03-12 10:24:00,MES,Sell,1,5130.00,Market,Filled,1.20,Eval-01,Duplicate candidate exit
2026-03-12 11:15:00,UNKNOWN,Buy,1,100.00,Market,Filled,0.50,Eval-01,Unsupported symbol`

export const csvVariationFixture = `Date/Time,Instrument,Action,Filled Qty,Avg Fill Price,Order Type,Order Status,Commission,Account Name,Details,
03/14/2026 09:30:01,MESZ2026, Buy ,1,5120.25,Market,Filled,1.20,Eval-02,"Entry, with comma",
03/14/2026 09:32:00,MESZ2026,Sell,1,5124.25,Limit,Cancelled,1.20,Eval-02,Cancelled target,
03/14/2026 09:33:00,MESZ2026,Sell,1,5124.25,Limit,Filled,1.20,Eval-02,Actual target,
03/14/2026 09:33:00,MESZ2026,Sell,1,5124.25,Limit,Filled,1.20,Eval-02,Actual target,
2026-03-14,EURUSD.P,Buy,0.50,1.0840,Market,,2.10,FX-01,Missing status column style,
2026-03-14 10:00:00,EURUSD.P,Sell,0.50,1.0850,Market,,2.10,FX-01,Exit,
2026-03-14 10:15:00,MES,Buy,1,"51,2,0.25",Market,Filled,1.20,Eval-02,Malformed number,
`

export const noisyOrderFixture = `Timestamp,Symbol,Side,Quantity,Price,Type,Status,Fee,Account,Description
2026-03-15 09:30:00,MES,Buy,1,5100.25,Market,Filled,1.20,Eval-Noise,Entry
2026-03-15 09:30:10,MES,Sell,1,5101.25,Limit,Pending,0.00,Eval-Noise,Working target
2026-03-15 09:31:00,,Deposit,,,Balance,Completed,0.00,Eval-Noise,Cash deposit
2026-03-15 09:32:00,,Withdrawal,,,Balance,Completed,0.00,Eval-Noise,Cash withdrawal
2026-03-15 09:33:00,MES,Sell,1,5098.25,Stop,Filled,1.20,Eval-Noise,Stop fill
2026-03-15 09:34:00,,Fee,,,Fee,Completed,3.50,Eval-Noise,Platform fee`

export const scaleAndReversalFixture = `Timestamp,Symbol,Side,Quantity,Price,Type,Status,Fee,Account,Description
2026-03-16 09:30:00,MNQ,Sell,1,18200.00,Market,Filled,1.00,Eval-03,Short starter
2026-03-16 09:31:00,MNQ,Sell,1,18210.00,Market,Partially Filled,1.00,Eval-03,Scale in
2026-03-16 09:33:00,MNQ,Buy,1,18195.00,Limit,Filled,1.00,Eval-03,Partial cover
2026-03-16 09:35:00,MNQ,Buy,2,18180.00,Market,Filled,2.00,Eval-03,Full reversal
2026-03-16 09:38:00,MNQ,Sell,1,18190.00,Market,Filled,1.00,Eval-03,Close long leftover`

export const interleavedSymbolsFixture = `Timestamp,Symbol,Side,Quantity,Price,Type,Status,Fee,Account,Description
2026-03-17 09:30:00,MES,Buy,1,5110.25,Market,Filled,1.20,Eval-04,MES entry
2026-03-17 09:30:30,MCL,Buy,1,72.15,Market,Filled,1.00,Eval-04,MCL entry
2026-03-17 09:31:00,MES,Sell,1,5112.25,Limit,Filled,1.20,Eval-04,MES exit
2026-03-17 09:31:30,MCL,Sell,1,72.35,Limit,Filled,1.00,Eval-04,MCL exit`

export const openLeftoverFixture = `Timestamp,Symbol,Side,Quantity,Price,Type,Status,Fee,Account,Description
2026-03-18 09:30:00,MES,Buy,1,5130.25,Market,Filled,1.20,Eval-05,Entry only`

export const repeatedScalpFixture = `Timestamp,Symbol,Side,Quantity,Price,Type,Status,Fee,Account,Description
2026-03-19 09:30:00,MES,Buy,1,5140.25,Market,Filled,1.20,Eval-06,Scalp one entry
2026-03-19 09:31:00,MES,Sell,1,5141.25,Market,Filled,1.20,Eval-06,Scalp one exit
2026-03-19 10:30:00,MES,Buy,1,5140.25,Market,Filled,1.20,Eval-06,Scalp two entry
2026-03-19 10:31:00,MES,Sell,1,5141.25,Market,Filled,1.20,Eval-06,Scalp two exit`

export const tradeLevelFixture = `Trade Date,Symbol,Side,Quantity,Entry Price,Exit Price,Fee,Account,Description
2026-03-20 09:30:00,MES,Buy,1,5150.25,5153.25,2.40,Eval-07,Trade-level export row
2026-03-20 10:00:00,MNQ,Sell,1,18300.00,18290.00,2.00,Eval-07,Trade-level short row`