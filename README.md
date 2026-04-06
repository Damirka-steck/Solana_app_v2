# Revault — Токенизация реальных активов на Solana

> $228 трлн недвижимости в мире. 97% людей не могут инвестировать. Revault это меняет.

**Revault** — платформа токенизации реальных активов с автоматическим распределением дохода, автоверификацией через eGov.kz и P2P вторичным рынком на Solana.

🌐 **Live Demo:** https://revaults.nikcnn.xyz  
📄 **Program ID:** `aSfgH8cQ5aqtShNxub1FseKnyk2FDsLMZckN2MgoMUf`  
🔗 **Сеть:** Solana Devnet

---

## Какую проблему решает Revault

Инвестирование в реальные активы сегодня — привилегия для богатых:

| Проблема | Влияние | Решение Revault |
|----------|---------|-----------------|
| Порог входа $40-80K | 78% людей не могут инвестировать | Фракционное владение от $10 |
| Продажа доли — 6-12 мес | Капитал заморожен | P2P рынок с escrow — секунды |
| 8-15% на посредников | Комиссии съедают доход | Смарт-контракт — $0.001 |
| Ручное распределение дохода | Бухгалтерия, ошибки, задержки | Авто-yield пропорционально долям |
| Нет доверия к посредникам | Мошенничество, непрозрачность | On-chain верификация через eGov |
| Локальные рынки | Ограниченная аудитория | Блокчейн = глобальный доступ |

---

## Как это работает

```
Создание актива → Автоверификация → Токенизация → Покупка долей → Доход
      │                   │                │              │            │
  Документ +         eGov API +        SPL Mint +     SOL→owner    deposit_yield
  ИИН/БИН +         ИИН checksum       MintTo         токены→     →claim_yield
  IPFS upload       SHA-256 check       Vault          investor    (авто)
```

### Полный End-to-End Flow

1. **Владелец** загружает документ на IPFS, вводит ИИН/БИН, кадастровый номер
2. **Автоверификация** проверяет 5 критериев без участия человека: метаданные, IPFS документ, SHA-256 хеш, ИИН/БИН контрольная сумма, eGov.kz реестр
3. Если 4/5 проверок пройдены → `verify_asset` вызывается автоматически
4. **Инвестор** покупает доли за SOL → токены на кошелёк
5. **Владелец** вносит доход → контракт распределяет пропорционально
6. **Держатель** забирает yield в один клик
7. **P2P рынок** — продажа долей через on-chain escrow

---

## Технологии

| Компонент | Технология |
|-----------|-----------|
| Блокчейн | Solana (Devnet) |
| Смарт-контракт | Anchor Framework v0.30.1 (Rust) |
| Токены | SPL Token Standard |
| Фронтенд | Next.js 14, TypeScript, Tailwind CSS v3 |
| Кошельки | Phantom, Solflare, Coinbase, Ledger |
| RPC | Helius Devnet |
| Хранилище | IPFS (Pinata) |
| Верификация | eGov.kz Open Data API, ИИН/БИН checksum |
| Деплой | Ubuntu + Nginx + PM2 |

---

## Смарт-контракт: 11 инструкций

| Инструкция | Описание | Категория |
|-----------|----------|-----------|
| `init_platform` | Создаёт Platform PDA, назначает верификатора | Setup |
| `set_verifier` | Смена верификатора (только authority) | Setup |
| `init_asset` | Создаёт Asset с proof-of-asset данными | Asset |
| `init_asset_mint` | SPL Mint + Vault + MintTo | Asset |
| `verify_asset` | Верификация (is_verified, is_active) | Verify |
| `buy_shares` | SOL→owner, токены→investor через CPI | Trade |
| `deposit_yield` | SOL→yield_vault PDA | Yield |
| `claim_yield` | Пропорциональный расчёт + PDA-подпись | Yield |
| `create_sell_order` | Токены→escrow PDA | P2P |
| `execute_order` | SOL→seller, токены→buyer + yield transfer | P2P |
| `cancel_order` | Возврат токенов из escrow | P2P |

---

## PDA-архитектура (8 типов)

| PDA | Seeds | Назначение |
|-----|-------|-----------|
| Platform | `["platform"]` | Глобальный аккаунт, верификатор |
| Asset | `["asset", owner, name]` | Данные актива, proof, статус |
| Mint | `["mint", asset]` | SPL Mint (выпуск токенов) |
| Vault | `["vault", asset]` | Token Account (хранение) |
| Holder | `["holder", asset, buyer]` | Запись инвестора |
| Yield Vault | `["yield_vault", asset]` | SOL для выплаты дохода |
| Order | `["order", asset, seller, idx]` | Ордер вторичного рынка |
| Escrow | `["escrow", order]` | Эскроу при P2P торговле |

---

## Proof-of-Asset: 5 уровней верификации

Верификация полностью автоматическая — человек не участвует в принятии решения:

1. **Метаданные** — проверка заполненности name, description, type, proof_details
2. **IPFS документ** — проверка доступности файла по CID через HTTP HEAD
3. **SHA-256 хеш** — хеш вычислен в браузере и записан on-chain (immutable)
4. **ИИН/БИН** — математическая проверка контрольной суммы (алгоритм РК)
5. **eGov.kz** — кадастровый номер проверяется по государственному реестру земельных участков

Если 4 из 5 критических проверок пройдены → `verify_asset` вызывается автоматически.

---

## Безопасность

- **PDA Ownership** — токены в vault/escrow, недоступны без правильной инструкции
- **Checked Arithmetic** — checked_add, checked_mul, checked_sub (overflow невозможен)
- **Yield Protection** — деактивация актива невозможна пока есть невыплаченный yield
- **P2P Yield Transfer** — при продаже yield_claimed пропорционально переносится
- **API Security** — Pinata JWT и eGov key на backend (Next.js API Routes)
- **Proof Immutability** — SHA-256 хеш on-chain, подмена документа обнаруживается

---

## Фронтенд: 6 страниц

| Страница | URL | Функционал |
|---------|-----|-----------|
| Маркетплейс | `/` | Список активов, поиск, категории, статистика |
| Создание | `/create` | Форма + IPFS + ИИН/БИН + eGov проверка |
| Актив | `/asset/:id` | Детали, покупка, yield, P2P, история |
| Дашборд | `/dashboard` | Портфель, инвестиции, ордера, транзакции |
| P2P Рынок | `/market` | Ордербук, покупка/отмена |
| Верификация | `/verify` | Автопроверка 5 критериев + auto-confirm |

---

## Быстрый старт

### Требования

- WSL + Ubuntu / Linux / macOS
- Rust, Solana CLI, Anchor CLI v0.30.1
- Node.js 20+

### Установка

```bash
# Клонировать
git clone https://github.com/Damirka-steck/Solana_app_v2.git
cd Solana_app_v2

# Контракт
anchor build
solana config set --url devnet
anchor deploy

# Фронтенд
cd app
npm install --legacy-peer-deps
cp ../target/idl/realyield.json src/lib/idl.json
npm run dev
```

Откройте http://localhost:3000, подключите Phantom (Devnet).

### Тест-сценарий

1. `/verify` → Инициализировать платформу
2. `/create` → Создать актив (ИИН + кадастровый номер + документ)
3. `/verify` → Автоверификация запустится при открытии
4. Вторым кошельком → купить доли
5. Первым кошельком → внести yield
6. Вторым → забрать yield
7. Создать ордер на продажу → `/market` → купить третьим кошельком

---

## Конкурентные преимущества

| | Revault | Homebase (US) | RealT (US) |
|-|---------|---------------|------------|
| Блокчейн | Solana | Ethereum | Ethereum |
| Комиссия | $0.001 | $5-20 | $5-20 |
| Верификация | eGov авто | Ручная | Ручная |
| Вторичный рынок | P2P on-chain | Нет | Uniswap |
| Yield | Авто-контракт | Ручной | Ручной |
| Рынок | Центральная Азия | США | США |

**Первая платформа токенизации реальных активов для рынка Центральной Азии.**

---

## Roadmap

| Фаза | Статус | Что включает |
|------|--------|-------------|
| MVP | ✅ Готово | 11 инструкций, IPFS + eGov, P2P escrow, авто-yield, 6 страниц UI |
| Mainnet | Планируется | Аудит контракта, KYC/AML, мобильное приложение, партнёрства |
| Scale | Концепция | DAO-голосование, мультичейн (Wormhole), Oracle автоверификация |

---

## Структура проекта

```
Solana_app_v2/
├── programs/realyield/src/lib.rs    # Смарт-контракт (11 инструкций)
├── Anchor.toml                       # Конфиг Anchor
├── app/                              # Next.js фронтенд
│   ├── src/app/                      # 6 страниц (App Router)
│   ├── src/hooks/useProgram.ts       # Все blockchain операции
│   ├── src/lib/ipfs.ts              # IPFS загрузка
│   ├── src/lib/egov.ts              # eGov API клиент
│   ├── src/lib/validation.ts        # ИИН/БИН валидация
│   ├── src/lib/transactions.ts      # Парсинг транзакций
│   ├── src/lib/constants.ts         # Program ID, RPC
│   ├── src/lib/idl.json             # Anchor IDL
│   ├── src/components/              # UI компоненты
│   └── src/app/api/                 # Backend API routes (eGov, IPFS proxy)
```

---

## Команда

Разработано для **Decentralon 5.0** — National Solana Hackathon by Decentrathon

Направление: **Blockchain** — Tokenization of Real-World Assets (RWA)

---

## Лицензия

MIT
