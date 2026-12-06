# Share-card music: 2-Axis source audit

The [bank](../src/lib/shareCardMusic.ts) uses a **2-Axis Soundtrack Architecture**:
- **Axis 1 (`GAME_MUSIC_OVERRIDES` + `THEME_MUSIC_POOLS` + `GAME_THEME_MAP`)**: 100% of 49 game lore profiles mapped to 8 thematic tags plus 21 game-specific signature override entries.
- **Axis 2 (`musicBank` + `contextMusic` + `bottomTableMusic`)**: Purged of pop/romance filler; every track has an explicit `[TITLE]` or LRCLIB-verified `[LYRIC]` reason (`5–12 words`, `<= 70 chars`, no nested quotes).

# Removed filler & retired tracks

- `Thanh Xuân` (Da LAB), `Bài Này Chill Phết` (Đen & Min), `Đen Đá Không Đường` (AMEE), `Gác Lại Âu Lo` (Da LAB & Miu Lê), `Cheap Thrills` (Sia), `See You Again` (Wiz Khalifa & Charlie Puth), `Hai Phút Hơn` (Pháo), `Dynamite` (BTS), `Blinding Lights` (The Weeknd), `Chắc Ai Đó Sẽ Về` (Sơn Tùng M-TP), `See Tình` (Hoàng Thùy Linh), `Bùa Yêu` (Bích Phương), `Happy` (Pharrell Williams), `Umbrella` (Rihanna), `Bad Guy` (Billie Eilish), `Someone Like You` (Adele).
- Retired earlier: `Why Can't We Be Friends?` (War), `We Are Family` (Sister Sledge), `Celebration` (Kool & The Gang), `You've Got a Friend in Me` (Randy Newman), `All The Small Things` (blink-182), `Zero` (Imagine Dragons), `Remember the Name` (Fort Minor), `Đừng Về Trễ` (Sơn Tùng M-TP).

# Axis 1a: Game Overrides (`GAME_MUSIC_OVERRIDES`)

| Game slug(s) | Market | Title — artist | `mood` | `onlyOutcomes` | Verbatim `musicQuote` | LRCLIB Excerpt |
|---|---|---|---|---|---|---|
| `critter-kitchen` | VN | Nấu Ăn Cho Em — Đen | `win` | — | Mặt Trời vàng như trứng chiên | [L10; 6w](https://lrclib.net/api/get/30085872) |
| `tiny-towns`, `everdell` | VN | Một Nhà — Da LAB | `win` | — | Khi hai ta về một nhà | [L1; 6w](https://lrclib.net/api/get/3851753) |
| `everdell-silverfrost` | INTL | Let It Go — Idina Menzel | `neutral` | — | — | — |
| `everdell-silverfrost` | VN | Mình Cùng Nhau Đóng Băng — Thùy Chi | `neutral` | — | — | — |
| `love-letter` | INTL | Love Story — Taylor Swift | `win` | — | You'll be the prince, and I'll be the princess | [L16; 9w](https://lrclib.net/api/get/8049972) |
| `ark-nova`, `wondrous-creatures` | INTL | Roar — Katy Perry | `win` | — | 'Cause I am a champion, and you're gonna hear me roar | [L16; 11w](https://lrclib.net/api/get/12900438) |
| `old-kings-crown` | INTL | Viva La Vida — Coldplay | `win` | — | Now the old king is dead, long live the king | [L8; 10w](https://lrclib.net/api/get/4147944) |
| `long-shot-the-dice-game`, `tiletum`, `white-castle` | INTL | Viva La Vida — Coldplay | `neutral` | — | I used to roll the dice | [L5; 6w](https://lrclib.net/api/get/4147944) |
| `stardew-valley`, `parks` | INTL | Take Me Home, Country Roads — John Denver | `neutral` | — | Country roads, take me home | [L5; 5w](https://lrclib.net/api/get/7300733) |
| `parks`, `faraway`, `darwins-journey` | VN | Đi Để Trở Về — Soobin Hoàng Sơn | `neutral` | — | Cuộc đời tôi là những chuyến đi dài | [L6; 8w](https://lrclib.net/api/get/3852322) |
| `mind-mgmt` | VN | Đưa Nhau Đi Trốn — Đen & Linh Cáo | `win` | `win` | Ah em ơi đi trốn với anh | [L8; 7w](https://lrclib.net/api/get/8905127) |
| `mind-mgmt` | VN | Trốn Tìm — Đen | `neutral` | `win, tie` | Anh đi tìm thì em trốn, anh đi trốn em không tìm | [L5; 12w](https://lrclib.net/api/get/17400763) |
| `mind-mgmt` | INTL | Every Breath You Take — The Police | `win` | `win` | Since you've gone, I've been lost without a trace | [L20; 9w](https://lrclib.net/api/get/7199287) |
| `modern-art`, `splendor-duel` | INTL | 7 rings — Ariana Grande | `win` | — | Gee, thanks, just bought it | [L14; 5w](https://lrclib.net/api/get/41039268) |
| `maskmen` | INTL | Eye of the Tiger — Survivor | `win` | — | It's the thrill of the fight | [L11; 6w](https://lrclib.net/api/get/7076783) |
| `deep-sea-adventure`, `sail` | VN | Chìm Sâu — RPT MCK | `loss` | — | You got me, got me chìm sâu | [L5; 7w](https://lrclib.net/api/get/31480410) |
| `deep-sea-adventure`, `sail` | INTL | Rolling in the Deep — Adele | `neutral` | — | Go ahead and sell me out and I'll lay your ship bare | [L4; 12w](https://lrclib.net/api/get/7137377) |
| `deep-sea-adventure`, `sail` | INTL | My Heart Will Go On — Celine Dion | `loss` | — | My heart will go on and on | [L11; 7w](https://lrclib.net/api/get/5594687) |

# Axis 1b: Theme Pools (`THEME_MUSIC_POOLS`)

| ThemeTag | Market | Title — artist | `mood` | Verbatim `musicQuote` | LRCLIB Excerpt |
|---|---|---|---|---|---|
| `bluff_deception` | VN | Tháng Tư Là Lời Nói Dối Của Em — Hà Anh Tuấn | `neutral` | — | — |
| `bluff_deception` | VN | Kẻ Cắp Gặp Bà Già — Hoàng Thùy Linh | `win` | — | — |
| `bluff_deception` | INTL | Poker Face — Lady Gaga | `win` | — | — |
| `bluff_deception` | VN | Sáng Mắt Chưa — Trúc Nhân | `win` | Giờ em đã sáng mắt chưa? | [L27; 6w](https://lrclib.net/api/get/4830079) |
| `bluff_deception` | INTL | Enemy — Imagine Dragons | `chaos` | Everybody wants to be my enemy | [L9; 6w](https://lrclib.net/api/get/5227252) |
| `bluff_deception` | VN | Thật Bất Ngờ — Trúc Nhân | `chaos` | — | — |
| `spy_chase` | VN | Chạy Ngay Đi — Sơn Tùng M-TP | `chaos` | — | — |
| `spy_chase` | INTL | Enemy — Imagine Dragons | `chaos` | Everybody wants to be my enemy | [L9; 6w](https://lrclib.net/api/get/5227252) |
| `spy_chase` | INTL | Poker Face — Lady Gaga | `win` | — | — |
| `money_tycoon` | VN | Mang Tiền Về Cho Mẹ — Đen | `win` | Mang tiền về cho mẹ | [L1; 5w](https://lrclib.net/api/get/3573011) |
| `money_tycoon` | INTL | Money, Money, Money — ABBA | `neutral` | Money, money, money, must be funny | [L9; 6w](https://lrclib.net/api/get/40641248) |
| `money_tycoon` | INTL | MONEY — LISA | `win` | I came here to drop some money, dropping all my money | [L14; 11w](https://lrclib.net/api/get/3364957) |
| `money_tycoon` | INTL | Billionaire — Travie McCoy & Bruno Mars | `win` | The world better prepare for when I'm a billionaire | [L8; 9w](https://lrclib.net/api/get/5131605) |
| `money_tycoon` | INTL | Price Tag — Jessie J | `loss` | It's not about the money, money, money | [L15; 7w](https://lrclib.net/api/get/8277602) |
| `ocean_voyage` | VN | Chìm Sâu — RPT MCK | `loss` | You got me, got me chìm sâu | [L5; 7w](https://lrclib.net/api/get/31480410) |
| `ocean_voyage` | INTL | My Heart Will Go On — Celine Dion | `loss` | My heart will go on and on | [L11; 7w](https://lrclib.net/api/get/5594687) |
| `ocean_voyage` | INTL | Rolling in the Deep — Adele | `neutral` | Go ahead and sell me out and I'll lay your ship bare | [L4; 12w](https://lrclib.net/api/get/7137377) |
| `ocean_voyage` | VN | Sóng Gió — Jack & K-ICM | `chaos` | — | — |
| `ocean_voyage` | VN | Lạc Trôi — Sơn Tùng M-TP | `loss` | Bâng khuâng mình ta lạc trôi giữa đời | [L14; 8w](https://lrclib.net/api/get/3851647) |
| `nature_build` | INTL | What a Wonderful World — Louis Armstrong | `neutral` | I see trees of green, red roses too | [L1; 8w](https://lrclib.net/api/get/31659885) |
| `nature_build` | INTL | On Top of the World — Imagine Dragons | `win` | I'm on top of the world | [L13; 6w](https://lrclib.net/api/get/7502783) |
| `nature_build` | INTL | Counting Stars — OneRepublic | `neutral` | Said no more counting dollars, we'll be counting stars | [L4; 9w](https://lrclib.net/api/get/24934380) |
| `battle_survival` | INTL | Warriors — Imagine Dragons | `win` | We are the warriors that built this town | [L9; 8w](https://lrclib.net/api/get/8293851) |
| `battle_survival` | INTL | Legends Never Die — Against The Current | `win` | Every time you bleed for reaching greatness | [L18; 7w](https://lrclib.net/api/get/7141512) |
| `battle_survival` | INTL | Believer — Imagine Dragons | `win` | You made me a, you made me a believer, believer | [L16; 10w](https://lrclib.net/api/get/8275520) |
| `battle_survival` | VN | Đường Đến Ngày Vinh Quang — Bức Tường | `win` | Đường đến những ngày vinh quang | [L19; 6w](https://lrclib.net/api/get/36037764) |
| `battle_survival` | INTL | Enemy — Imagine Dragons | `chaos` | Everybody wants to be my enemy | [L9; 6w](https://lrclib.net/api/get/5227252) |
| `kingdom_court` | INTL | Royals — Lorde | `loss` | And we'll never be royals (royals) | [L11; 6w](https://lrclib.net/api/get/30896262) |
| `kingdom_court` | VN | Để Mị Nói Cho Mà Nghe — Hoàng Thùy Linh | `win` | Để Mị nói cho mà nghe | [L1; 6w](https://lrclib.net/api/get/7683551) |
| `kingdom_court` | INTL | We Are the Champions — Queen | `win` | We are the champions, my friends | [L9; 6w](https://lrclib.net/api/get/7531618) |
| `push_luck` | INTL | Get Lucky — Daft Punk | `win` | I'm up all night to get lucky | [L12; 7w](https://lrclib.net/api/get/7842185) |
| `push_luck` | INTL | Oops!... I Did It Again — Britney Spears | `loss` | Oops, I did it again | [L10; 5w](https://lrclib.net/api/get/7470366) |
| `push_luck` | INTL | Counting Stars — OneRepublic | `neutral` | Said no more counting dollars, we'll be counting stars | [L4; 9w](https://lrclib.net/api/get/24934380) |
| `push_luck` | VN | Thật Bất Ngờ — Trúc Nhân | `chaos` | — | — |
| `push_luck` | VN | Chạy Ngay Đi — Sơn Tùng M-TP | `chaos` | — | — |

# Axis 2: Dedicated bottom-table bank (`bottomTableMusic`: 10 loss-only tracks)

| # | Market | Title — artist | Verbatim `musicQuote` | LRCLIB Excerpt |
|---:|---|---|---|---|
| 1 | INTL | The Sound of Silence — Simon & Garfunkel | Hello darkness, my old friend | [L1; 5w](https://lrclib.net/api/get/7787280) |
| 2 | INTL | Fix You — Coldplay | When you try your best, but you don't succeed | [L1; 9w](https://lrclib.net/api/get/7227050) |
| 3 | INTL | Bad Day — Daniel Powter | You had a bad day, the camera don't lie (`recordLow` uses L6: You stand in the line just to hit a new low) | [L15; 9w](https://lrclib.net/api/get/7821321) / [L6; 11w](https://lrclib.net/api/get/7821321) |
| 4 | INTL | Hello — Adele | Hello from the other side | [L11; 5w](https://lrclib.net/api/get/7136713) |
| 5 | INTL | Boulevard of Broken Dreams — Green Day | But it's home to me, and I walk alone | [L4; 9w](https://lrclib.net/api/get/7174797) |
| 6 | VN | Cắt Đôi Nỗi Sầu — Tăng Duy Tân | Cắt đôi nỗi sầu anh buông tay cắt đôi nỗi sầu | [L5; 11w](https://lrclib.net/api/get/23303100) |
| 7 | VN | Lạc Trôi — Sơn Tùng M-TP | Bâng khuâng mình ta lạc trôi giữa đời | [L14; 8w](https://lrclib.net/api/get/3851647) |
| 8 | VN | Chìm Sâu — RPT MCK | You got me, got me chìm sâu | [L5; 7w](https://lrclib.net/api/get/31480410) |
| 9 | VN | Sóng Gió — Jack & K-ICM | — | — |
| 10 | VN | Bạc Phận — Jack & K-ICM | — | — |

# Axis 2: Core outcome desks (`musicBank`)

## close (9)
| # | Market | Title — artist | Verbatim `musicQuote` | LRCLIB Excerpt |
|---:|---|---|---|---|
| 1 | VN | Suýt Nữa Thì — Andiez | — | — |
| 2 | VN | Một Bước Yêu Vạn Dặm Đau — Mr. Siro | Chỉ còn vài gang tấc nhưng lại xa xôi | [L7; 9w](https://lrclib.net/api/get/8063381) |
| 3 | VN | Giá Như — Soobin Hoàng Sơn | — | — |
| 4 | INTL | Almost Is Never Enough — Ariana Grande | Almost, almost is never enough | [L9; 5w](https://lrclib.net/api/get/8353579) |
| 5 | INTL | Rolling in the Deep — Adele | They keep me thinking that we almost had it all | [L10; 10w](https://lrclib.net/api/get/7137377) |
| 6 | INTL | In the End — Linkin Park | But in the end, it doesn't even matter | [L25; 8w](https://lrclib.net/api/get/7683630) |
| 7 | INTL | Lose Yourself — Eminem | This opportunity comes once in a lifetime | [L31; 7w](https://lrclib.net/api/get/30651950) |
| 8 | INTL | The Final Countdown — Europe | — | — |
| 9 | INTL | Under Pressure — Queen & David Bowie | — | — |

## blowout (9)
| # | Market | Title — artist | Verbatim `musicQuote` | LRCLIB Excerpt |
|---:|---|---|---|---|
| 1 | INTL | We Are the Champions — Queen | We are the champions, my friends | [L9; 6w](https://lrclib.net/api/get/7531618) |
| 2 | VN | Không Phải Dạng Vừa Đâu — Sơn Tùng M-TP | Tôi không phải dạng vừa đâu | [L16; 6w](https://lrclib.net/api/get/9242273) |
| 3 | INTL | Unstoppable — Sia | Yeah, I win every single game | [L16; 6w](https://lrclib.net/api/get/3827403) |
| 4 | VN | Sáng Mắt Chưa — Trúc Nhân | Giờ em đã sáng mắt chưa? | [L27; 6w](https://lrclib.net/api/get/4830079) |
| 5 | VN | Lớn Rồi Còn Khóc Nhè — Trúc Nhân | Nay lớn cớ sao lại khóc nhè | [L46; 7w](https://lrclib.net/api/get/31975347) |
| 6 | INTL | Another One Bites the Dust — Queen | — | — |
| 7 | INTL | Sorry Not Sorry — Demi Lovato | — | — |
| 8 | VN | Để Mị Nói Cho Mà Nghe — Hoàng Thùy Linh | Để Mị nói cho mà nghe | [L1; 6w](https://lrclib.net/api/get/7683551) |
| 9 | INTL | All I Do Is Win — DJ Khaled | All I do is win, win, win, no matter what | [L5; 10w](https://lrclib.net/api/get/5071183) |

## standard (8)
| # | Market | Title — artist | Verbatim `musicQuote` | LRCLIB Excerpt |
|---:|---|---|---|---|
| 1 | INTL | The Winner Takes It All — ABBA | So the winner takes it all | [L70; 6w](https://lrclib.net/api/get/8160981) |
| 2 | VN | Mang Tiền Về Cho Mẹ — Đen | Mang tiền về cho mẹ | [L1; 5w](https://lrclib.net/api/get/3573011) |
| 3 | INTL | Shake It Off — Taylor Swift | 'Cause the players gonna play, play, play, play, play | [L13; 9w](https://lrclib.net/api/get/7052863) |
| 4 | VN | Chạy Ngay Đi — Sơn Tùng M-TP | — | — |
| 5 | INTL | Poker Face — Lady Gaga | — | — |
| 6 | INTL | One More Time — Daft Punk | — | — |
| 7 | VN | Kẻ Cắp Gặp Bà Già — Hoàng Thùy Linh | — | — |
| 8 | INTL | Get Lucky — Daft Punk | I'm up all night to get lucky | [L12; 7w](https://lrclib.net/api/get/7842185) |

## lowest (5)
| # | Market | Title — artist | Verbatim `musicQuote` | LRCLIB Excerpt |
|---:|---|---|---|---|
| 1 | INTL | Price Tag — Jessie J | It's not about the money, money, money | [L15; 7w](https://lrclib.net/api/get/8277602) |
| 2 | INTL | Low — Flo Rida | — | — |
| 3 | VN | Chuyện Cũ Bỏ Qua — Bích Phương | Chuyện cũ mình bỏ qua | [L23; 5w](https://lrclib.net/api/get/9549511) |
| 4 | VN | Trốn Tìm — Đen | Tìm hoài tìm mãi nên quên lối về | [L4; 8w](https://lrclib.net/api/get/17400763) |
| 5 | INTL | Counting Stars — OneRepublic | Said no more counting dollars, we'll be counting stars | [L4; 9w](https://lrclib.net/api/get/24934380) |

## tie (5)
| # | Market | Title — artist | Verbatim `musicQuote` | LRCLIB Excerpt |
|---:|---|---|---|---|
| 1 | VN | Một Nhà — Da LAB | Khi hai ta về một nhà | [L1; 6w](https://lrclib.net/api/get/3851753) |
| 2 | VN | Tình Bạn Diệu Kỳ — Ricky Star | — | — |
| 3 | INTL | Count on Me — Bruno Mars | You can count on me like one, two, three | [L11; 9w](https://lrclib.net/api/get/3725274) |
| 4 | INTL | We're All In This Together — High School Musical Cast | And it shows when we stand, hand in hand | [L28; 9w](https://lrclib.net/api/get/1725424) |
| 5 | INTL | We Are the Champions — Queen | We are the champions, my friends | [L9; 6w](https://lrclib.net/api/get/7531618) |

## coopWon (6)
| # | Market | Title — artist | Verbatim `musicQuote` | LRCLIB Excerpt |
|---:|---|---|---|---|
| 1 | INTL | We Will Rock You — Queen | We will, we will rock you | [L6; 6w](https://lrclib.net/api/get/25937959) |
| 2 | VN | Đường Đến Ngày Vinh Quang — Bức Tường | Đường đến những ngày vinh quang | [L19; 6w](https://lrclib.net/api/get/36037764) |
| 3 | INTL | We're All In This Together — High School Musical Cast | And it shows when we stand, hand in hand | [L28; 9w](https://lrclib.net/api/get/1725424) |
| 4 | INTL | On Top of the World — Imagine Dragons | I'm on top of the world | [L13; 6w](https://lrclib.net/api/get/7502783) |
| 5 | INTL | Warriors — Imagine Dragons | We are the warriors that built this town | [L9; 8w](https://lrclib.net/api/get/8293851) |
| 6 | INTL | Legends Never Die — Against The Current | Every time you bleed for reaching greatness | [L18; 7w](https://lrclib.net/api/get/7141512) |

## coopLost (8)
| # | Market | Title — artist | Verbatim `musicQuote` | LRCLIB Excerpt |
|---:|---|---|---|---|
| 1 | VN | Đi Về Nhà — Đen & JustaTee | — | — |
| 2 | INTL | Help! — The Beatles | — | — |
| 3 | VN | Vì Tôi Còn Sống — Tiên Tiên | Cứ sai đi vì cuộc đời cho phép | [L14; 8w](https://lrclib.net/api/get/3852186) |
| 4 | INTL | Wrecking Ball — Miley Cyrus | All you ever did was wreck me | [L12; 7w](https://lrclib.net/api/get/29261287) |
| 5 | VN | Đau Để Trưởng Thành — Only C | Ừ thì anh phải đứng dậy thôi | [L3; 7w](https://lrclib.net/api/get/9045556) |
| 6 | INTL | Apologize — OneRepublic | That it's too late to apologize, it's too late | [L9; 9w](https://lrclib.net/api/get/7599823) |
| 7 | VN | Buồn Thì Cứ Khóc Đi — Lynk Lee | Mình quen rồi đấy ừ thì cứ khóc đi | [L15; 9w](https://lrclib.net/api/get/7683038) |
| 8 | INTL | Numb — Linkin Park | I've become so numb, I can't feel you there | [L8; 9w](https://lrclib.net/api/get/36067637) |

## crowded (6)
| # | Market | Title — artist | Verbatim `musicQuote` | LRCLIB Excerpt |
|---:|---|---|---|---|
| 1 | INTL | Let's Get It Started — Black Eyed Peas | Let's get it started, in here | [L1; 6w](https://lrclib.net/api/get/1032525) |
| 2 | INTL | Party Rock Anthem — LMFAO | — | — |
| 3 | VN | Đi Đu Đưa Đi — Bích Phương | — | — |
| 4 | VN | Thật Bất Ngờ — Trúc Nhân | — | — |
| 5 | INTL | Gangnam Style — PSY | — | — |
| 6 | VN | Kẻ Cắp Gặp Bà Già — Hoàng Thùy Linh | — | — |

# Axis 2: Situational context pools (`contextMusic`)

- **`recordLow` (10)**, **`cellarGap` (10)**, **`negativeLast` (10)**: draw 100% from the loss-only `bottomTableMusic` pool above (`recordLow` opens with `Bad Day` L6: `You stand in the line just to hit a new low`).
- **`streak` (8):** Unstoppable (`3827403`), Không Phải Dạng Vừa Đâu (`9242273`), All I Do Is Win (`5071183`), Sáng Mắt Chưa (`4830079`), Roar (`12900438`), Để Mị Nói Cho Mà Nghe (`7683551`), Oops!... I Did It Again (`7470366`), Lớn Rồi Còn Khóc Nhè (`31975347`).
- **`record` (8):** Hall of Fame (`1025009`), Đường Đến Ngày Vinh Quang (`36037764`), We Are the Champions (`7531618`), Không Phải Dạng Vừa Đâu (`9242273`), Titanium (`7891344`), Mang Tiền Về Cho Mẹ (`3573011`), On Top of the World (`7502783`), Legends Never Die (`7141512`).
- **`marathon` (6):**
  - `I Want to Break Free — Queen` (`I want to break free, I want to break free`, [L1; 10w](https://lrclib.net/api/get/7961303))
  - `Đi Về Nhà — Đen & JustaTee` (`—`)
  - `Hotel California — Eagles` (`Last thing I remember, I was running for the door`, [L35; 10w](https://lrclib.net/api/get/23865868))
  - `Wake Me Up — Avicii` (`—`)
  - `Trốn Tìm — Đen` (`Tìm hoài tìm mãi nên quên lối về`, [L4; 8w](https://lrclib.net/api/get/17400763))
  - `Stayin' Alive — Bee Gees` (`—`)
- **`blitz` (5):**
  - `Don't Stop Me Now — Queen` (`I'm travelling at the speed of light`, [L14; 7w](https://lrclib.net/api/get/8167612))
  - `The Final Countdown — Europe` (`—`)
  - `Chạy Ngay Đi — Sơn Tùng M-TP` (`—`)
  - `One More Time — Daft Punk` (`—`)
  - `Let's Get It Started — Black Eyed Peas` (`Let's get it started, in here`, [L1; 6w](https://lrclib.net/api/get/1032525))
- **`duel` (8):**
  - `Eye of the Tiger — Survivor` (`It's the thrill of the fight`, [L11; 6w](https://lrclib.net/api/get/7076783))
  - `Ghen — Erik & Min` (`—`)
  - `Bad Blood — Taylor Swift` (`'Cause baby, now we got bad blood`, [L1; 7w](https://lrclib.net/api/get/7066038))
  - `Sáng Mắt Chưa — Trúc Nhân` (`Giờ em đã sáng mắt chưa?`, [L27; 6w](https://lrclib.net/api/get/4830079))
  - `Enemy — Imagine Dragons` (`Everybody wants to be my enemy`, [L9; 6w](https://lrclib.net/api/get/5227252))
  - `Kẻ Cắp Gặp Bà Già — Hoàng Thùy Linh` (`—`)
  - `The Winner Takes It All — ABBA` (`So the winner takes it all`, [L70; 6w](https://lrclib.net/api/get/8160981))
  - `Poker Face — Lady Gaga` (`—`)
