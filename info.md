Introduction
You have probably heard this advice: "Invest in stocks to grow your wealth."

But what exactly are stocks? And how do people actually make money from them?

What is Stock Trading?
A stock is ownership in a company — when you own Apple stock, you own a tiny piece of Apple.

A share is one unit of that ownership — companies split ownership into millions of shares, and you buy however many you want.

Stock represents ownership in a company through shares.

Ticker and Trader
The stock market is where people buy and sell shares — like NSE (National Stock Exchange of India) and BSE (Bombay Stock Exchange) in India, or NYSE and NASDAQ in the US.

A ticker symbol is a short code that identifies a company — Apple is AAPL, Microsoft is MSFT.

A trader is someone (or something, like our AI agent) who buys and sells shares to make a profit.

Company	Ticker
Apple	AAPL
Microsoft	MSFT
Nvidia	NVDA
Infosys	INFY
Quick Reference
Term	Meaning
Stock	Ownership in a company
Share	One unit of that ownership
Stock Market	Where shares are bought and sold
Ticker Symbol	Short code for a company (AAPL, MSFT)
Trader	Buys and sells shares to profit
The Goal of Trading
The goal of trading: Buy shares at a lower price, sell at a higher price.

How do you make a profit?

You buy 1 share of Apple at $150
Apple's price rises to $180
You sell the share at $180
Your profit = 
180
−
180
−
150 = $30
Current Price, Price History & Indicators
The tricky part is knowing when to buy. If you buy when the price is already high and it drops, you lose money. So traders look at:

Current price — what is the price right now?
Price history — has the price been going up or down recently?
Indicators — are there warning signs that the price might drop soon?
When all of these look good together, it is a good time to buy. When something looks risky, it is better to wait.

But doing this manually for every stock, every day, takes hours.

What if an AI agent could do all of this — in seconds?

Note
We are using virtual money, not real money. The agent will analyse real market data and place simulated trades. No actual money is involved — think of it like a stock market video game with real prices.
What We Are Building
By the end of this unit, you will have an agent that responds to:

"Should I buy Apple stock?"
And returns:
DECISION: HOLD
CONFIDENCE: Medium

Current Price: $189.42
Recent trend: Rising — $184.10 → $185.80 → $187.20 → $188.95 → $189.42

RSI(14): 68.4 → Approaching Overbought — the stock has been rising fast.
         A short-term pullback is possible before the next move up.

50-day SMA: $181.40 | 200-day SMA: $172.60
→ Golden Cross — the long-term trend is bullish.

Rationale: The long-term trend is healthy (Golden Cross), but RSI is approaching
overbought territory. Waiting for RSI to cool below 60 before entering
reduces the risk of buying at a short-term peak.

The Problem With LLM
You have already built agents using LangChain. Agents use tools to answer questions that an LLM cannot answer from memory alone.

So, what happens if we ask an LLM directly about a stock?

"Should I buy Apple stock right now?"

The LLM responds:

"Apple is a fundamentally strong company with diversified revenue streams, consistent earnings, and a loyal customer base..."

That is not a trading answer. The LLM is giving general knowledge — not live market information.

The Real-Time Data Gap
The LLM has no idea:

What Apple's price is at this moment
Whether the price has been rising or falling this week
Whether the signals suggest a good entry point today
To answer trading questions, the agent needs tools that fetch live market data and calculate patterns from that data in real time.

Trading Agent — Core Components
Component	Purpose
Gemini 2.5 Flash	Reasoning — interprets signals and makes BUY/SELL/HOLD decisions
TwelveData API	Live stock prices, price history, RSI, SMA
LangChain	Connects the model and tools into an agent
Steps to Build the Trading Agent
Creating the Agent
Creating the Stock Price Tool
Creating the Price History Tool
Understanding RSI and SMA
Creating the RSI & SMA Tool
Configuring the Agent and Running It



Step 1: Creating the Agent
Installing the Packages
PYTHON

1
!pip install langchain langchain-google-genai
Initializing the Model
Go to Google AI Studio → Create API Key. Add it to Colab Secrets as GOOGLE_API_KEY.

PYTHON

123456
from langchain.chat_models import init_chat_modelfrom google.colab import userdatagoogle_api_key = userdata.get('GOOGLE_API_KEY')model = init_chat_model("google_genai:gemini-2.5-flash", api_key=google_api_key)
Create the Agent
PYTHON

1234567
from langchain.agents import create_agentagent = create_agent(    model=model,    tools=[],    system_prompt="You are a stock trading analyst.")
create_agent creates an agent that calls tools in a loop until it has enough information to give a final answer.

Step 2: Creating the Stock Price Tool
What Data Do We Need?
The first question any trading analysis asks is: what is the stock's price right now?

There are several financial data APIs available:

API	Free Limit	Notes
Yahoo Finance	Unlimited (unofficial)	Increasingly blocked in 2025
Alpha Vantage	25 calls/day	Too restrictive for live use
Polygon.io	Limited free tier	Complex setup
TwelveData	800 credits/day	Simple HTTP requests, no extra library
What is TwelveData?
TwelveData is a financial data API that gives us live stock prices, price history, and technical indicators like RSI and SMA. It is one of the most popular free APIs for stock market data.

Getting TwelveData API Key
Go to twelvedata.com → Sign Up (free, no credit card)
Dashboard → Copy your API Key
Add it to Colab Secrets as TWELVEDATA_API_KEY
Understanding the Price API
Fetching real-time stock price data for Apple using the TwelveData API:

PYTHON

12345678910111213
import requestsfrom google.colab import userdatatwelvedata_api_key = userdata.get('TWELVEDATA_API_KEY')url = "https://api.twelvedata.com/price"params = {    "symbol": "AAPL",    "apikey": twelvedata_api_key}response = requests.get(url, params=params)print(response.json())
Collapse
Output:

PYTHON

1
{"price": "189.4200"}
Note
For Indian stocks, use the exchange suffix — for example, Infosys: "symbol": "INFY:NSE"
Building the Stock Price Tool
PYTHON

123456789101112
from langchain.tools import tool@tooldef get_stock_price(ticker: str) -> str:    """Get the current market price for a stock. Example: ticker='AAPL'"""    url = "https://api.twelvedata.com/price"    params = {"symbol": ticker, "apikey": twelvedata_api_key}    response = requests.get(url, params=params)    data = response.json()    if "price" not in data:        return f"Could not fetch price for {ticker}: {data.get('message', 'Unknown error')}"    return f"{ticker} current price: ${float(data['price']):.2f}"
Collapse
Testing the Tool
PYTHON

1
print(get_stock_price.invoke({"ticker": "AAPL"}))
Step 3: Creating the Price History Tool
What Do We Need Next?
Knowing the current price tells us where the stock is. Knowing the price history tells us where it has been — and whether the trend is moving up or down.

Understanding the Time Series API
PYTHON

12345678910
url = "https://api.twelvedata.com/time_series"params = {    "symbol": "AAPL",    "interval": "1day",    "outputsize": "10",    "apikey": twelvedata_api_key}response = requests.get(url, params=params)print(response.json())
The API returns a list of daily closing prices. outputsize=10 gives us the last 10 trading days.

Building the Price History Tool
PYTHON

12345678910111213141516171819
@tooldef get_price_history(ticker: str) -> str:    """Get the last 10 days of closing prices for a stock. Example: ticker='AAPL'"""    url = "https://api.twelvedata.com/time_series"    params = {        "symbol": ticker,        "interval": "1day",        "outputsize": "10",        "apikey": twelvedata_api_key    }    response = requests.get(url, params=params)    data = response.json()    if "values" not in data:        return f"Could not fetch price history for {ticker}: {data.get('message', 'Unknown error')}"    prices = [        f"  {item['datetime']}: ${float(item['close']):.2f}"        for item in reversed(data["values"])    ]    return f"{ticker} closing prices (last 10 days):\n" + "\n".join(prices)
Collapse
Step 4: Understanding RSI and SMA
We now have price data — current price and history. But just looking at the price is not enough. We need indicators that help us understand what the price is doing — is it rising too fast? Is the trend healthy?

We will use two popular indicators: RSI and SMA.

RSI — Relative Strength Index
RSI tells us if a stock has been bought too much or sold too much recently.

RSI > 70 → Too many people buying → Overbought → price may drop soon
RSI < 30 → Too many people selling → Oversold → price may rise soon
RSI 30–70 → Normal range — no warning sign
RSI is a number from 0 to 100.

Example: If Apple's RSI is 75, it means lots of people have been buying Apple recently. When too many people buy at once, the price often drops a bit afterwards — like a sale that ends and prices go back to normal.

SMA — Simple Moving Average
The average closing price over the last N days. Like your exam average over the semester — a better indicator of your overall performance than any single test.

50-day SMA — average of the last 50 trading days → short-term trend
200-day SMA — average of the last 200 trading days → long-term trend
What to watch:

If today's price is above the 50-day SMA → stock is performing better than its recent average
If the 50-day SMA is above the 200-day SMA → Golden Cross → long-term uptrend
If the 50-day SMA is below the 200-day SMA → Death Cross → long-term downtrend
Quick Reference
Indicator	Value	What It Means
RSI	< 30	Oversold — price may rise soon
RSI	30–70	Normal — no warning
RSI	> 70	Overbought — price may drop soon
SMA	50-day > 200-day	Golden Cross — price trending up
SMA	50-day < 200-day	Death Cross — price trending down
Step 5: Creating the RSI & SMA Tool
Understanding the RSI API
Fetching the 14-day RSI for Apple:

PYTHON

12345678910
url = "https://api.twelvedata.com/rsi"params = {    "symbol": "AAPL",    "interval": "1day",    "time_period": "14",    "apikey": twelvedata_api_key}response = requests.get(url, params=params)print(response.json())
Building the RSI Tool
PYTHON

12345678910111213141516171819202122
@tooldef calculate_rsi(ticker: str) -> str:    """Calculate the current RSI for a stock to check if it is overbought or oversold. Example: ticker='AAPL'"""    url = "https://api.twelvedata.com/rsi"    params = {        "symbol": ticker,        "interval": "1day",        "time_period": "14",        "apikey": twelvedata_api_key    }    response = requests.get(url, params=params)    data = response.json()    if "values" not in data:        return f"Could not fetch RSI for {ticker}: {data.get('message', 'Unknown error')}"    rsi = float(data["values"][0]["rsi"])    if rsi > 70:        signal = "Overbought — price may drop soon"    elif rsi < 30:        signal = "Oversold — price may rise soon"    else:        signal = "Normal"    return f"{ticker} RSI(14): {rsi:.1f} → {signal}" 
Collapse
Understanding the SMA API
Fetching the 50-day SMA for Apple:

PYTHON

12345678910
url = "https://api.twelvedata.com/sma"params = {    "symbol": "AAPL",    "interval": "1day",    "time_period": "50",    "apikey": twelvedata_api_key}response = requests.get(url, params=params)print(response.json())
Note
time_period=50 does NOT mean "return only one value." It means "calculate SMA using a 50-day window." The API gives those rolling SMA calculations for many dates.
Building the SMA Tool
The SMA tool makes two API calls — one for the 50-day average and one for the 200-day average — then compares them:

Asks API for short-term average price (50-day)
Asks API for long-term average price (200-day)
Compares them
Returns whether the trend looks strong or weak
PYTHON

123456789101112131415161718192021222324252627282930313233
@tooldef get_sma(ticker: str) -> str:    """Get the 50-day and 200-day Simple Moving Averages to check the long-term price trend. Example: ticker='AAPL'"""    base_params = {        "symbol": ticker,        "interval": "1day",        "apikey": twelvedata_api_key    }    response_50 = requests.get(        "https://api.twelvedata.com/sma",        params={**base_params, "time_period": "50"}    )    response_200 = requests.get(        "https://api.twelvedata.com/sma",        params={**base_params, "time_period": "200"}    )    data_50 = response_50.json()    data_200 = response_200.json()    if "values" not in data_50 or "values" not in data_200:        return f"Could not fetch SMA for {ticker}"    sma_50 = float(data_50["values"][0]["sma"])    sma_200 = float(data_200["values"][0]["sma"])    if sma_50 > sma_200:        trend = "Golden Cross — long-term uptrend (Bullish)"    else:        trend = "Death Cross — long-term downtrend (Bearish)"    return f"{ticker} 50-day SMA: ${sma_50:.2f} | 200-day SMA: ${sma_200:.2f} | {trend}" 
Collapse
Step 6: Configuring the Agent and Running It
We now have all four tools. Let's put them together into the complete agent.

Define the System Prompt
PYTHON

12345678910111213141516171819202122
system_prompt = """You are a stock trading analyst.When asked to analyse a stock, follow these steps in order:1. Get the current price → get_stock_price2. Get the recent price history → get_price_history3. Calculate RSI → calculate_rsi4. Get the 50-day and 200-day SMA → get_smaThen output your analysis in this format:DECISION: BUY / SELL / HOLDCONFIDENCE: High / Medium / LowCurrent Price: $[price]Recent trend: [describe the direction from price history]RSI(14): [value] → [Overbought / Neutral / Oversold]SMA: [Golden Cross / Death Cross] — [short explanation]Rationale: [2 sentences explaining the decision based on the signals above]Do not skip any tool. Always run all four before giving a decision."""
Collapse
Configure & Run the Agent
PYTHON

1234567
from langchain.agents import create_agentagent = create_agent(    model=model,    tools=[get_stock_price, get_price_history, calculate_rsi, get_sma],    system_prompt=system_prompt)
Run the Agent
PYTHON

1234
response = agent.invoke({    "messages": [{"role": "user", "content": "Should I buy Apple stock?"}]})print(response["messages"][-1].content)
Try More Queries
PYTHON

1234
response = agent.invoke({    "messages": [{"role": "user", "content": "Give me a full analysis of Nvidia."}]})print(response["messages"][-1].content)
PYTHON

1234
response = agent.invoke({    "messages": [{"role": "user", "content": "Apple vs Microsoft — which looks technically stronger?"}]})print(response["messages"][-1].content)


Introduction
In the previous unit, we built an agent that reads price data and indicators like RSI and SMA. It knows the current price, whether the price has been going up or down, and whether the long-term trend is healthy.

But there is something no price chart can predict:

27 January 2025 — Nvidia dropped 17% in a single day.

DeepSeek built an AI nearly as powerful as the best US models — at a fraction of the cost. If AI gets cheaper to run, companies need fewer of Nvidia's expensive chips. Investors panicked and sold, wiping $600 billion of Nvidia's value in hours.

Source: Wikipedia
27 February 2024 — Meta surged 17% in a single day.

Meta reported 25% revenue growth and surprised everyone by sharing profits with investors for the very first time (called a dividend). The market hadn't expected either — the stock jumped 17% in a single day.

Source: CNBC
2025 stock market crash — $6 trillion wiped from global markets in 48 hours.

Trump announced new import taxes on nearly every country, threatening global trade. Markets lost $6 trillion in two days. A week later, he paused the tariffs for 90 days — and stocks surged 9.5% in a single session.

Source: Wikipedia
The price charts showed nothing unusual before any of these events. All indicators looked normal. An agent that only reads price data would have missed all of them.

The missing piece is news.

In this unit, we add news awareness to the agent — and the power to place real simulated trades based on its decisions.

How Will the Agent Decide?
The agent will look at all the data together and make a decision. If it decides to BUY, it will place a practice order with virtual money.

Situation	Decision
Price trending up + RSI normal + News is positive	BUY
Price trending up + RSI overbought (too many buyers)	HOLD (wait for price to settle)
News is negative (bad headlines)	HOLD or SELL
Price trending down + Death Cross	SELL (if we own the stock)
Steps to Build
Adding the News Tool
Setting Up Practice Trading
Adding the Buy/Sell Tool
Adding Tools to Check What We Own
Running the Final Agent
Step 1: Adding the News Tool
Why Do We Need News?
Nvidia dropped 17% because of a news event, not because of any price pattern. To make better decisions, our agent needs to read the latest news about a company.

Financial News APIs
There are many APIs that provide news data:

Alpha Vantage News
Bloomberg API
Reuters API
NewsAPI
Polygon.io
Marketaux
Finnhub
Why Finnhub?
We will use Finnhub because:

It is free (60 calls per minute)
It gives company-specific news (not general news)
It has a simple API — just one function call to get headlines
It works for US and international stocks
When we ask Finnhub for Apple news, it returns headlines like:
- "Apple reports record App Store revenue"
- "Apple faces EU antitrust review"

Our agent will read these headlines and decide if the news is good or bad for the stock.

Install & Set Up Finnhub
PYTHON

1
!pip install finnhub-python
Go to finnhub.io → Sign Up (free, no credit card) → Dashboard → Copy your API Key. Add it to Colab Secrets as FINNHUB_API_KEY.

PYTHON

1234
import finnhubfrom google.colab import userdatafinnhub_client = finnhub.Client(api_key=userdata.get('FINNHUB_API_KEY'))
Fetching News
PYTHON

1234567
from datetime import datetime, timedeltatoday = datetime.now().strftime("%Y-%m-%d")week_ago = (datetime.now() - timedelta(days=7)).strftime("%Y-%m-%d")news = finnhub_client.company_news("AAPL", _from=week_ago, to=today)print(news[:2])
Fetching the last 7 days of Apple's company news. _from is the start date and to is the end date.

Building the News Tool
PYTHON

1234567891011

from langchain.tools import tool
from datetime import datetime, timedelta

@tool
def get_company_news(ticker: str) -> str:
    """Get the latest 5 news headlines for a stock from the past 7 days. Example: ticker='AAPL'"""
    today = datetime.now().strftime("%Y-%m-%d")
    week_ago = (datetime.now() - timedelta(days=7)).strftime("%Y-%m-%d")
    news = finnhub_client.company_news(ticker, _from=week_ago, to=today)
    if not news:
        return f"No recent news found for {ticker} in the past 7 days."
    headlines = [f"  • {item['headline']}" for item in news[:5]]
    return f"Latest news for {ticker}:\n" + "\n".join(headlines)


    We take the most recent 5 headlines and let our agent read them to judge if the news is positive, negative, or neutral.

Step 2: Setting Up Practice Trading
What is Practice Trading?
When our agent decides to BUY a stock, we want it to actually place an order — but with fake money, not real money. This is called paper trading or practice trading.

Think of it like practice mode in a video game:

You get virtual money to play with ($100,000)
You can buy and sell real stocks at real prices
If you lose money, you lose only virtual money — no real loss
You can see all your orders and check if your strategy works
Why Alpaca?
There are several trading platforms available: Zerodha (India), Webull, Interactive Brokers, Robinhood, TD Ameritrade, E*Trade.

We will use Alpaca because:

Free practice account with $100,000 virtual money
No approval needed — sign up and start immediately
Simple REST API — just HTTP requests
Real market prices — practice orders execute at actual stock prices
Get Alpaca API Keys
Go to alpaca.markets → Sign Up (free, no credit card required)
Dashboard → Paper Trading → API Keys → Generate Key Pair
Add both to Colab Secrets:
ALPACA_API_KEY
ALPACA_SECRET_KEY
Getting Account Details
import requests
from google.colab import userdata

ALPACA_BASE_URL = "https://paper-api.alpaca.markets"

alpaca_headers = {
    "APCA-API-KEY-ID": userdata.get("ALPACA_API_KEY"),
    "APCA-API-SECRET-KEY": userdata.get("ALPACA_SECRET_KEY")
}

response = requests.get(f"{ALPACA_BASE_URL}/v2/account", headers=alpaca_headers)
print(response.json())

Your paper trading account starts with $100,000. You will see the same balance in your Alpaca dashboard.

Note
v2/account means: get account details using Alpaca API version 2.
Step 3: Adding the Buy/Sell Tool
How Does Buying Work?
When our agent decides to buy Apple stock, it needs to tell Alpaca exactly what to do:

Which stock? → Apple (AAPL)
How many shares? → 1 share (we keep it small for safety)
Buy or sell? → Buy
At what price? → Current market price (whatever it is right now)
Understanding the Parameters
Parameter	What It Means	Example
symbol	The stock ticker to trade	"AAPL"
qty	How many shares to buy or sell	"1" — we use 1 share for safety
side	Direction of the trade	"buy" or "sell"
type	How the order executes	"market" = at current price, immediately
timeinforce	How long the order stays open	"day" = valid for today's session only
Placing a Market Buy Order via Alpaca

response = requests.post(
    f"{ALPACA_BASE_URL}/v2/orders",
    json={
        "symbol": "AAPL",
        "qty": "1",
        "side": "buy",
        "type": "market",
        "time_in_force": "day"
    },
    headers={**alpaca_headers, "Content-Type": "application/json"}
)
print(response.json())


Building the Place Order Tool

@tool
def place_order(ticker: str, side: str, quantity: int) -> str:
    """Place a paper trade market order on Alpaca. side must be 'buy' or 'sell'. Example: ticker='AAPL', side='buy', quantity=1"""
    response = requests.post(
        f"{ALPACA_BASE_URL}/v2/orders",
        json={
            "symbol": ticker,
            "qty": str(quantity),
            "side": side.lower(),
            "type": "market",
            "time_in_force": "day"
        },
        headers={**alpaca_headers, "Content-Type": "application/json"}
    )
    data = response.json()
    if "id" not in data:
        return f"Order failed: {data.get('message', 'Unknown error')}"
    return f"Paper trade placed: {side.upper()} {quantity} share(s) of {ticker} | Order ID: {data['id']}"


    Returns a success message with the Order ID if the trade is placed, or an error message if the order fails.

Step 4: Adding Tools to Check What We Own
After buying stocks, the agent needs to know:

What stocks do I own right now? (and am I making profit or loss?)
How much virtual money do I have left?
Check Stocks We Own
PYTHON

12
response = requests.get(f"{ALPACA_BASE_URL}/v2/positions", headers=alpaca_headers)print(response.json())
What each field means:

symbol — the stock we own (AAPL = Apple)
qty — how many shares we bought
avg_entry_price — the price we paid when we bought
current_price — the price right now
unrealized_pl — our profit or loss (current price minus what we paid)


unrealized_pl — our profit or loss (current price minus what we paid)
PYTHON

123456789101112131415
@tooldef get_stocks_owned() -> str:    """Check what stocks we currently own and if we are making profit or loss."""    response = requests.get(f"{ALPACA_BASE_URL}/v2/positions", headers=alpaca_headers)    positions = response.json()    if not positions:        return "You do not own any stocks yet."    result = "Stocks you own:\n"    for p in positions:        result += (            f"  {p['symbol']}: {p['qty']} share(s) | "            f"Bought at: ${float(p['avg_entry_price']):.2f} | "            f"Profit/Loss: ${float(p['unrealized_pl']):.2f}\n"        )    return result
Collapse
Check Virtual Money Balance
PYTHON

123456789
@tooldef get_balance() -> str:    """Check how much virtual money we have left to buy stocks."""    response = requests.get(f"{ALPACA_BASE_URL}/v2/account", headers=alpaca_headers)    data = response.json()    return (        f"Total account value: ${float(data['equity']):,.2f} | "        f"Available to spend: ${float(data['buying_power']):,.2f}"    )
Testing the Tools
PYTHON

12345
print(get_balance.invoke({}))# Total account value: $100,000.00 | Available to spend: $200,000.00print(get_stocks_owned.invoke({}))# You do not own any stocks yet.
Step 5: Running the Final Agent
Updating the System Prompt
PYTHON

1234567891011121314151617181920212223242526272829303132333435363738
system_prompt = """You are a professional stock trading analyst with the ability to place paper trades.When asked to analyse a stock, follow these steps in order:1. Get the current price → get_stock_price2. Get the recent price history → get_price_history3. Calculate RSI → calculate_rsi4. Get the 50-day and 200-day SMA → get_sma5. Get recent news headlines → get_company_news6. Read the headlines and judge whether the news is Positive, Neutral, or Negative for the stock7. Look at all the data together and output the analysis in this format:═══════════════════════════════════════════STOCK ANALYSIS REPORT: [TICKER]═══════════════════════════════════════════DECISION: BUY / SELL / HOLDCONFIDENCE: High / Medium / LowCurrent Price: $[price]Recent trend: [describe direction from price history]RSI(14): [value] → [Overbought / Neutral / Oversold]SMA: [Golden Cross / Death Cross] — [short explanation]News: [Positive / Neutral / Negative]Key headlines:  • [headline 1]  • [headline 2]Rationale: [2-3 sentences combining all signals to explain the decision]Risk Note: This is a paper trading simulation for educational purposes only.═══════════════════════════════════════════EXECUTION RULE:- DECISION is BUY with High or Medium confidence → call place_order to buy 1 share- DECISION is SELL with High confidence and you already hold the stock → call place_order to sell 1 share- DECISION is HOLD → do not place any order"""
Collapse
Configure the Agent
PYTHON

123456789101112131415161718192021
from langchain.chat_models import init_chat_modelfrom langchain.agents import create_agentfrom google.colab import userdatagoogle_api_key = userdata.get('GOOGLE_API_KEY')model = init_chat_model("google_genai:gemini-2.5-flash", api_key=google_api_key)agent = create_agent(    model=model,    tools=[        get_stock_price,        get_price_history,        calculate_rsi,        get_sma,        get_company_news,        place_order,        get_stocks_owned,        get_balance    ],    system_prompt=system_prompt)
Collapse
Run the Agent
PYTHON

1234
response = agent.invoke({    "messages": [{"role": "user", "content": "Should I buy Nvidia today?"}]})print(response["messages"][-1].content)
Try It Like a Real Trading Simulator
PYTHON

1234
response = agent.invoke({    "messages": [{"role": "user", "content": "What stocks do I own? Am I making profit?"}]})print(response["messages"][-1].content)

Next Unit


Introduction
We built a stock trading agent that reads stock data, news headlines, and places practice trades. The agent gives us a final answer — BUY, SELL, or HOLD.

But here is the challenge: we have no idea what happened inside the agent.

Did it read the news before or after checking RSI?
Which tool did it call first?
Why did it decide to HOLD instead of BUY?
If the answer is wrong, where exactly did it go wrong?
Right now, the agent is a black box. We give it a question, and it gives us an answer. We cannot see the steps in between.

The Problem — Debugging LLM Applications is Hard
Imagine asking the agent:

"Should I buy Nvidia today?"

The agent responds: "HOLD — The stock looks risky right now."

But when you check manually, Nvidia's RSI is normal, the news is positive, and the price is trending up. Why did the agent say HOLD?

Without monitoring, you have no way to know:

Did the agent even call the tool?
Did the RSI tool return an error?
Did the agent misinterpret the data?
The Current Approach — Print Statements
The typical approach is to add print() statements everywhere:

PYTHON

12345
print("Calling get_stock_price...")print(f"Price result: {price}")print("Calling calculate_rsi...")print(f"RSI result: {rsi}")# ... and so on
Problems with this approach:

You have to add print statements manually to every tool
The output is messy and hard to read
You cannot see the full picture of what happened
You cannot go back and check previous runs
In production, print statements are not useful
Why is LLM Debugging Different?
Traditional code debugging is straightforward — you can set breakpoints, inspect variables, and trace execution line by line.

But LLM applications are different:

The LLM decides which tools to call (not predetermined)
The order of execution can change based on the input
Responses are non-deterministic
Errors can happen at multiple levels (API, tool, LLM reasoning)
Observability
Observability means being able to see everything that happens inside your application — every input, every output, every tool call, every decision.

Components
Component	What It Does
Traces	A complete record of every step the agent took
Debugging	See exactly where something went wrong
Monitoring	Track performance over time
Observability vs. Evaluation
We are already familiar with evaluation — measuring whether the LLM's output is correct, relevant, and useful.

Aspect	Evaluation	Observability
Question it answers	Is the output correct?	What steps did the agent take?
When we use it	After getting the output	During and after execution
What it shows	Quality score (good/bad)	Flow (tool calls, inputs, outputs)
Example	"The agent gave a wrong BUY recommendation"	"The agent called the RSI tool but it returned an error, so it made a decision without RSI data"
Think of it this way:
Evaluation tells you the patient is sick.
Observability shows you the X-ray to find out why.

In practice, you need both — measure if the final output was correct, and also understand exactly what happened inside.

LLM Observability Tools
There are several tools available for observing and debugging LLM applications:

Datadog LLM
OpenTelemetry
LangSmith
What is LangSmith?
LangSmith is an observability platform for LLM applications. It lets you trace, debug, evaluate, and monitor your AI application.

We built our trading agent using LangChain. LangSmith is made by the same team and integrates automatically with LangChain applications — no extra code needed to get started.

Core Features
Feature	What It Does
Traces	Records every step your agent takes — inputs, outputs, tool calls, errors
Projects	Organizes traces by application (e.g., "Trading Agent", "RAG Assistant")
Token Usage	Tracks how many tokens each request uses
Monitoring	Dashboards and alerts for latency, errors, and costs
Prompt Engineering	Test prompts in a playground before deploying
Evaluation	Compare different versions of your agent
Monitoring tracks things like:

Latency — How much time a request takes (e.g., AI reply took 5 seconds)
Errors — Failed requests or bugs (e.g., API returned error 500)
Costs — How much money/token usage is happening (e.g., today used ₹500 worth of AI tokens)
Understanding Traces
A trace is a complete record of one execution of your LLM application — from the moment a user sends a message to when they receive a response.

A trace contains:

User input — The question or request
Tool calls — Which tools were called, in what order, with what inputs
Tool outputs — What each tool returned
LLM reasoning — How the model decided what to do
Final response — The answer sent back to the user
Timing — How long each step took
Errors — Any failures that occurred
Traces and Runs
A trace contains multiple runs. Each run is one unit of work — a single LLM call, a tool call, or a chain execution.

Think of it like a recipe:
The trace is the entire recipe.
Each run is one step.

Projects
A project is a container for traces from one application.

Setting Up LangSmith
Step 1: Creating a LangSmith Account
Go to smith.langchain.com
Click Sign Up (free, no credit card required)
Create an account using Google or email
Step 2: Generating an API Key
After signing in, click on Settings (gear icon)
Go to API Keys → Click Create API Key
Copy the key
Step 3: Securing the LangSmith API Key
We will use Colab Secrets to store the LangSmith API key securely.

In Colab, click the key icon in the left sidebar
Add a new secret named LANGSMITH_API_KEY
Paste your API key as the value
Step 4: Installing Required Packages
PYTHON

1
!pip install -U langchain-google-genai langsmith
Step 5: Enabling LangSmith Tracing
PYTHON

123456
import osfrom google.colab import userdataos.environ["LANGSMITH_TRACING"] = "true"os.environ["LANGSMITH_API_KEY"] = userdata.get("LANGSMITH_API_KEY")os.environ["LANGSMITH_PROJECT"] = "my-first-trace"
LANGSMITH_TRACING — Set to "true" to enable tracing
LANGSMITH_API_KEY — Your LangSmith API key for authentication
LANGSMITH_PROJECT — The project name where traces will be stored
Step 6: Making a Request to the Model

Use the invoke() method to make a request. This call is automatically traced to LangSmith.

from langchain.chat_models import init_chat_model
from google.colab import userdata

api_key = userdata.get("GEMINI_API_KEY")

model = init_chat_model(
    "google_genai:gemini-2.5-flash",
    api_key=api_key
)

response = model.invoke("What is observability in software?")
print(response.content)

After running this, go to your LangSmith project — you will see the trace appear with every step recorded automatically.

Introduction
Observability means being able to see everything that happens inside your application — every input, every output, every tool call, every decision.

When Visibility is Everything
On 1 August 2012, Knight Capital Group — one of the largest trading firms in the US — deployed a software update. A bug activated old, unused code.

For 45 minutes, the algorithm placed thousands of unintended orders. The losses climbed: 
10
M
→
10
M
→
50M → 
200
M
→
200
M
→
440M.

Engineers could see the losses. But they had no visibility into what the algorithm was doing at each step — which stocks it was buying, in what sequence, why it kept going.

They could not see:
- Which stocks the algorithm was buying or selling
- What order or sequence the actions happened in
- Why the algorithm continued making bad trades

By the time they shut it down, $440 million was gone. Source: Wikipedia

This is what happens when we run a system we can't see inside.

Similarly, our trading agent makes decisions — which tools to use, how to read data, when to BUY or HOLD. Without being able to see what's happening, it's just as hidden as Knight Capital's system was that day.

Tracing Every Step with LangSmith
LangSmith gives us the visibility they did not have. With LangSmith we can:

See every tool call our agent makes
Debug issues by tracing the execution
Monitor performance and cost across all runs
Test prompt changes in the playground
Every AI system needs observability — finance, healthcare, retail, any domain where a wrong answer has consequences.

Why This Matters
Company Type	How They Use It
Fintech startups	Debug why the AI chatbot gave wrong loan advice to a customer
Hedge funds	Trace every decision the trading bot made during a market crash
Retail banking	Monitor token costs as millions of users query their AI assistant
Insurance firms	Audit which tools the agent called before recommending a policy
Advantages of Observability
See exactly which step failed — no more guessing when an answer is wrong
Understand why a decision was made — see what data the agent had at each step
Catch silent failures — errors that don't crash the agent but return bad data
Track cost and performance over time across all runs
Fix issues faster — root cause in under a minute instead of hours
Without Observability	With Observability
Wrong answer	Where did it go wrong?	See exactly which step failed
Silent error	Bad data returned, agent didn't crash	Hidden error detected and flagged
Root cause	Hours of manual log checking	Under 1 minute — open trace, see failure
Integrating LangSmith with the Trading Agent
We will add LangSmith tracing to our trading agent. After this, every time we ask the agent a question, LangSmith will record:

Every tool call (price, RSI, SMA, news)
The input and output of each tool
The time taken for each step
The final decision and reasoning
Steps
Setting Up LangSmith
Running the Agent with Tracing
Viewing Traces in the Dashboard
The Monitoring Dashboard
Debugging and Prompt Playground
Step 1: Setting Up LangSmith
Recap — Account, API Key, and Colab Secret
Go to smith.langchain.com → Sign Up (free, no credit card required)
Settings → API Keys → Create API Key → Copy the key
In Colab, add a secret named LANGSMITH_API_KEY and paste the key
Install Required Packages
PYTHON

1
!pip install -U langchain-google-genai langsmith
Enable Tracing
PYTHON

123456
import osfrom google.colab import userdataos.environ["LANGSMITH_TRACING"] = "true"os.environ["LANGSMITH_API_KEY"] = userdata.get("LANGSMITH_API_KEY")os.environ["LANGSMITH_PROJECT"] = "trading-agent"
LANGSMITH_TRACING — Set to "true" to enable tracing
LANGSMITH_API_KEY — Our LangSmith API key for authentication
LANGSMITH_PROJECT — The project where traces will be stored
Step 2: Running the Agent with Tracing
The Stock Trading Agent is provided as initial code. Open the code reference for this unit, run all cells to load all tools and set up the agent, then return here.

Run a Query
PYTHON

1234
response = agent.invoke({    "messages": [{"role": "user", "content": "Should I buy Nvidia today?"}]})print(response["messages"][-1].content)
The agent runs normally and gives a response. Behind the scenes, every step is being recorded in LangSmith.

Step 3: Viewing Traces in the Dashboard
Go to smith.langchain.com and open the trading-agent project. Select any node in the tree to see the full input, output, and metadata for that step.

Each trace shows:

Field	Example
Run Type	LangGraph
Status	Success
Latency	2.62s
Tokens	1,580
Cost	$0.0006654
Input	User: "Should I buy Nvidia today?"
Output	AI: Decision: HOLD...
This is what observability means in practice — not just knowing something happened, but seeing exactly what, when, and at what cost.

Step 4: The Monitoring Dashboard
A single trace tells us what happened in one run. But to know if our agent is healthy across all its runs — today, yesterday, last week — we need the monitoring dashboard.

Think of it like a phone's battery usage screen — it shows which apps are draining the most power. The monitoring dashboard shows which tools are taking the most time and which runs are costing the most tokens.

The dashboard tracks:

Traces, LLM Calls, Tokens — volume of activity over time
Output Tokens, Tools — which tools are called most
Latency — how long each step is taking
Step 5: Debugging and Prompt Playground
Debugging
The trace view shows errors directly — for example, a ServerError (503 UNAVAILABLE) means the model hit a rate limit during execution. Without LangSmith's trace view, you'd just see a failed run with no idea which tool call caused it or where in the chain it broke.

Prompt Playground
We found the issue using the trace. Now we want to try a different instruction to see if it fixes the problem — but we don't want to update the actual code yet.

LangSmith has a Playground where you can test things out first:

Open the Playground
Choose your model (e.g., gemini-2.5-flash)
Write your new instructions with some sample data
Hit Run to see how it responds before making any real changes
Tracing Custom Functions
What We Can Trace Till Now
All tools in our trading agent are decorated with @tool. Because we set LANGSMITH_TRACING = "true", LangChain automatically records every @tool function as a named run — no extra code needed.

The Requirement
What if we write a plain Python helper function — not a @tool, just a regular function — for example, one that classifies whether a news headline is positive or negative?

PYTHON

12
def classify_news(headline: str) -> str:    ...
Example Without Tracing
PYTHON

12345678
def classify_news(headline: str) -> str:    if "profit" in headline.lower() or "growth" in headline.lower():        return "positive"    elif "loss" in headline.lower() or "crash" in headline.lower():        return "negative"    return "neutral"print(classify_news("Apple reports record App Store revenue"))
The function ran, but nothing was recorded — LangSmith has no trace of it at all.

Introducing @traceable
@traceable is a decorator from the langsmith library. Adding it to any plain Python function makes that function appear as a named run in the trace — exactly the same way @tool functions do.

PYTHON

12345
from langsmith import traceable@traceabledef classify_news(headline: str) -> str:    ...
With @traceable
PYTHON

1234567
import osfrom google.colab import userdatafrom langsmith import traceableos.environ["LANGSMITH_TRACING"] = "true"os.environ["LANGSMITH_API_KEY"] = userdata.get("LANGSMITH_API_KEY")os.environ["LANGSMITH_PROJECT"] = "tracable-demo"
Note
LangSmith tracing must be set before any LangChain calls.


from langsmith import traceable

@traceable
def classify_news(headline: str) -> str:
    if "profit" in headline.lower() or "growth" in headline.lower():
        return "positive"
    elif "loss" in headline.lower() or "crash" in headline.lower():
        return "negative"
    return "neutral"

print(classify_news("Apple reports record App Store revenue"))

Introduction
In the previous unit, we integrated LangSmith with our trading agent to trace and debug every decision it made.

In this unit, we apply fine-tuning to a real-world problem: building a fraud detection model that learns suspicious transaction patterns directly from bank data.

Scenario: Bank Fraud Detection Team
You've probably received a message like this from your bank:

"Was this you? $4,500 charged at an electronics store. Reply YES or NO."

That alert didn't come from a person reading every transaction. It came from a fraud-detection model running silently behind every swipe — flagging anything that doesn't look right.

Over this and the next session, we step into the team that builds and runs exactly that kind of model.

The Daily Struggle
Every day, banks process millions of transactions. The bank's existing rule-checker — a list of hand-written if-this-then-flag rules — generates thousands of alerts, but the outcome is rarely clean:

Most flagged transactions turn out to be false alarms (legitimate purchases wrongly flagged as fraud)
Real fraud still slips through unnoticed
Analysts waste hours reviewing transactions that were never suspicious
Customers get interrupted at checkout for purchases they actually made
Sources: Flagright · The Stack — 95% of bank alerts are false positives (McKinsey)

This is the limit of rule-based systems and human-only review. These methods look at one transaction at a time and miss the bigger picture.

Industry research from IBM and Feedzai shows that real fraud signals hide in subtle combinations — transaction type, amount, balance changes, timing — and that this kind of pattern recognition lives across millions of historical transactions, not in any document or rule list a team could write down by hand.

Sources: IBM — AI Fraud Detection in Banking · Feedzai — Fraud Detection for ML

What We're Building
A fraud detector that, given any single transaction:

Reads the transaction's details (type, amount, balance changes)
Outputs a structured risk verdict — HIGH or LOW
Why This Helps the Bank
One trained model replaces a long list of hand-written rules — no rules to maintain
Adapts to new fraud patterns by retraining, not by rewriting if-statements
Reasoning is human-readable, so analysts can audit each call
How We'll Teach the Model Fraud Patterns
Three ways exist to teach an LLM something new:

Approach	How it works	Why it doesn't fit here
Prompt Engineering	Paste examples in the prompt	The prompt would run out of room long before covering even a small slice of millions of fraud patterns
RAG	Look up documents when the model is asked a question	We don't have documents describing fraud — only patterns across 21M table rows. Patterns must be learned, not looked up
Fine-Tuning	Train the patterns directly into the model itself	Right fit ✓
When to Use What? — Recap
Need	Solution
Better formatting, tone, or style	Prompt Engineering
Access to documents	RAG
Consistent behavior, domain expertise, or learned patterns	Fine-Tuning
All of the above requirements	Combine all three
Fine-Tuning — Recap
Fine-tuning is the process of taking a pre-trained language model and further training it on a smaller, specialized dataset to adapt its behavior, style, or knowledge for specific tasks or domains.

I