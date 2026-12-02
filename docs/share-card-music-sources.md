# Share-card music: source audit

The [bank](../src/lib/shareCardMusic.ts) contains **144 distinct recordings across eight desks**. Each desk has 18 picks: 7 Vietnamese and 11 international. Odd-numbered slots show the title and artist; even-numbered slots add one short excerpt. The desk key is the mood tag. `musicMarket` classifies the recording, not the language of its title or the listener’s location.

## Coverage

| Scope | Recordings | Title only | Verified excerpts |
|---|---:|---:|---:|
| Vietnamese | 56 | 29 | 27 |
| International | 88 | 43 | 45 |
| All desks | 144 | 72 | 72 |

Checked 2026-12-01. The selection mixes evergreen bands with recent hits. For a dated check on the latter, the Spotify chart histories for the week ending **2026-11-26** place [để dành cho em](https://kworb.net/spotify/track/2HEd2fkMbbIclpv8pYvWW0.html) and [Như Một Người Rưng](https://kworb.net/spotify/track/3vazRRgWcQXqWVmD0PJejS.html) at #1 and #2 in Vietnam and [the cure](https://kworb.net/spotify/track/55pBIZO1cqoldeqpp5WR7H.html) at #7 globally. These examples document recency, not a popularity threshold for every pick.

## Reading the evidence

- **Recording** links point to a track ID. Apple exposes `trackName` and `artistName`; Deezer exposes `title`, `artist` and `contributors`. Thùy Chi’s recording uses the title, artist and album in its LRCLIB record. Card credits may move a feature out of the title, use a performer’s Vietnamese spelling, or omit a remaster label. The linked record identifies the edition.
- **Excerpt** links point to the exact LRCLIB record used, not search results. The locator is the first matching line in `plainLyrics` (one-based, **including blank lines**). Each `musicQuote` is a contiguous, case-sensitive substring of a single line, without translating, stripping accents, correcting punctuation or joining lines. Punctuation just outside the selected phrase is not part of it. Counts use whitespace-separated tokens, including for Vietnamese.
- These are public transcriptions, not artist-certified lyric sheets. Spelling and punctuation match the cited witness; they can differ across transcriptions. A source link is evidence of wording, not a licence. A dash means no lyric is displayed or claimed for that slot. If a future edit cannot be checked, omit `musicQuote` rather than filling the slot from memory.

## `close`

One last turn, a ticking clock or a race decided at the line.

| # | Market | Title — artist | Recording | Excerpt (line; words) |
|---:|---|---|---|---|
| 1 | VN | Một Bước Yêu Vạn Dặm Đau — Mr. Siro | [Deezer](https://api.deezer.com/track/3834780421) | — |
| 2 | INTL | The Chain — Fleetwood Mac | [Deezer](https://api.deezer.com/track/63480992) | [L9; 6](https://lrclib.net/api/get/7223899) |
| 3 | INTL | Livin' On A Prayer — Bon Jovi | [Deezer](https://api.deezer.com/track/538660022) | — |
| 4 | VN | Liệu Giờ — 2T feat. Văn | [Apple](https://itunes.apple.com/lookup?id=1760081260&country=vn) | [L18; 6](https://lrclib.net/api/get/38132251) |
| 5 | INTL | The Final Countdown — Europe | [Deezer](https://api.deezer.com/track/619310) | — |
| 6 | VN | Chỉ Một Đêm Nữa Thôi — RPT MCK & tlinh | [Deezer](https://api.deezer.com/track/4047671051) | [L58; 7](https://lrclib.net/api/get/3709293) |
| 7 | INTL | In A Minute — Lil Baby | [Apple](https://itunes.apple.com/lookup?id=1649121023&country=us) | — |
| 8 | INTL | In the End — Linkin Park | [Deezer](https://api.deezer.com/track/676183) | [L25; 8](https://lrclib.net/api/get/7683630) |
| 9 | VN | 2 Phút Hơn (KAIZ Remix) — Pháo | [Apple](https://itunes.apple.com/lookup?id=1545181211&country=vn) | — |
| 10 | INTL | The Edge Of Glory — Lady Gaga | [Deezer](https://api.deezer.com/track/11747946) | [L11; 6](https://lrclib.net/api/get/3932066) |
| 11 | VN | Chạy Ngay Đi — Sơn Tùng M-TP | [Apple](https://itunes.apple.com/lookup?id=1708733299&country=vn) | — |
| 12 | INTL | Lose Yourself — Eminem | [Deezer](https://api.deezer.com/track/1109731) | [L31; 7](https://lrclib.net/api/get/30651950) |
| 13 | VN | Chậm Lại Một Phút — Văn Mai Hương | [Apple](https://itunes.apple.com/lookup?id=1869274377&country=vn) | — |
| 14 | INTL | The Distance — CAKE | [Deezer](https://api.deezer.com/track/959356) | [L1; 6](https://lrclib.net/api/get/312134) |
| 15 | INTL | Clocks — Coldplay | [Deezer](https://api.deezer.com/track/3098841) | — |
| 16 | VN | Waiting For You — MONO & Onionn | [Apple](https://itunes.apple.com/lookup?id=1638255334&country=vn) | [L12; 8](https://lrclib.net/api/get/14221707) |
| 17 | INTL | Poker Face — Lady Gaga | [Deezer](https://api.deezer.com/track/2603558) | — |
| 18 | INTL | Eye of the Tiger — Survivor | [Deezer](https://api.deezer.com/track/576431) | [L11; 6](https://lrclib.net/api/get/7076783) |

## `blowout`

Runaway leads, swagger and victory anthems.

| # | Market | Title — artist | Recording | Excerpt (line; words) |
|---:|---|---|---|---|
| 1 | VN | Đại Minh Tinh — Văn Mai Hương & Hứa Kim Tuyền | [Apple](https://itunes.apple.com/lookup?id=1712485792&country=vn) | — |
| 2 | INTL | Don't Stop Me Now — Queen | [Deezer](https://api.deezer.com/track/4092329741) | [L16; 7](https://lrclib.net/api/get/8167612) |
| 3 | VN | Bigcityboi — Binz feat. Touliver | [Deezer](https://api.deezer.com/track/1009296642) | — |
| 4 | INTL | Hall of Fame — The Script | [Deezer](https://api.deezer.com/track/56893481) | [L14; 6](https://lrclib.net/api/get/1025009) |
| 5 | INTL | Can't Hold Us — Macklemore & Ryan Lewis feat. Ray Dalton | [Apple](https://itunes.apple.com/lookup?id=560097694&country=us) | — |
| 6 | VN | Đường Đến Ngày Vinh Quang — Bức Tường | [Deezer](https://api.deezer.com/track/3999996731) | [L19; 6](https://lrclib.net/api/get/36037764) |
| 7 | INTL | Seven Nation Army — The White Stripes | [Deezer](https://api.deezer.com/track/1153182282) | — |
| 8 | INTL | The Winner Takes It All — ABBA | [Deezer](https://api.deezer.com/track/884035) | [L70; 6](https://lrclib.net/api/get/8160981) |
| 9 | VN | NGẠO NGHỄ — Anh Tú Atus, isaac, RHYDER & HURRYKNG | [Apple](https://itunes.apple.com/lookup?id=1768284134&country=vn) | — |
| 10 | INTL | On Top Of The World — Imagine Dragons | [Deezer](https://api.deezer.com/track/63510362) | [L13; 6](https://lrclib.net/api/get/7502783) |
| 11 | INTL | Golden — HUNTR/X (EJAE, AUDREY NUNA & REI AMI) | [Apple](https://itunes.apple.com/lookup?id=1820264150&country=us) | — |
| 12 | VN | Không Phải Dạng Vừa Đâu — Sơn Tùng M-TP | [Apple](https://itunes.apple.com/lookup?id=1708742037&country=vn) | [L16; 6](https://lrclib.net/api/get/9242273) |
| 13 | INTL | Roar — Katy Perry | [Deezer](https://api.deezer.com/track/71645431) | — |
| 14 | VN | Bay — Thu Minh | [Deezer](https://api.deezer.com/track/72519265) | [L12; 8](https://lrclib.net/api/get/30099741) |
| 15 | INTL | The Best — Tina Turner | [Deezer](https://api.deezer.com/track/3142379) | — |
| 16 | INTL | We Are the Champions — Queen | [Deezer](https://api.deezer.com/track/4092339021) | [L9; 6](https://lrclib.net/api/get/7531618) |
| 17 | VN | Hãy Trao Cho Anh — Sơn Tùng M-TP feat. Snoop Dogg | [Apple](https://itunes.apple.com/lookup?id=1708863564&country=vn) | — |
| 18 | INTL | Unstoppable — Sia | [Deezer](https://api.deezer.com/track/117708444) | [L16; 6](https://lrclib.net/api/get/3827403) |

## `lowest`

The smallest score wins. Small things, low numbers, saving and doing without set the tone.

| # | Market | Title — artist | Recording | Excerpt (line; words) |
|---:|---|---|---|---|
| 1 | VN | Bài Này Chill Phết — Đen & MIN | [Apple](https://itunes.apple.com/lookup?id=1637380094&country=vn) | — |
| 2 | INTL | Cheap Thrills — Sia | [Deezer](https://api.deezer.com/track/118195184) | [L14; 9](https://lrclib.net/api/get/7140683) |
| 3 | VN | đen đá không đường — AMEE | [Apple](https://itunes.apple.com/lookup?id=1752120022&country=vn) | — |
| 4 | INTL | Price Tag — Jessie J feat. B.o.B | [Deezer](https://api.deezer.com/track/14405185) | [L18; 7](https://lrclib.net/api/get/4408201) |
| 5 | VN | Lối Nhỏ — Đen feat. Phương Anh Đào | [Apple](https://itunes.apple.com/lookup?id=1556531535&country=vn) | — |
| 6 | INTL | Down Under — Men At Work | [Deezer](https://api.deezer.com/track/1030221) | [L34; 6](https://lrclib.net/api/get/7264903) |
| 7 | INTL | Less Than Zero — The Weeknd | [Deezer](https://api.deezer.com/track/1614228292) | — |
| 8 | VN | Một Cú Lừa — Bích Phương | [Apple](https://itunes.apple.com/lookup?id=1822235647&country=vn) | [L27; 6](https://lrclib.net/api/get/24357424) |
| 9 | INTL | The Less I Know The Better — Tame Impala | [Deezer](https://api.deezer.com/track/103052662) | — |
| 10 | INTL | Everything Counts — Depeche Mode | [Deezer](https://api.deezer.com/track/68513660) | [L8; 7](https://lrclib.net/api/get/4779331) |
| 11 | VN | Trốn Tìm — Đen feat. MTV band | [Apple](https://itunes.apple.com/lookup?id=1567211954&country=vn) | — |
| 12 | INTL | A Little Less Conversation — Elvis Presley | [Deezer](https://api.deezer.com/track/404045132) | [L1; 9](https://lrclib.net/api/get/30505884) |
| 13 | INTL | All The Small Things — blink-182 | [Deezer](https://api.deezer.com/track/127354207) | — |
| 14 | VN | để dành cho em — Dangrangto & DONAL | [Apple](https://itunes.apple.com/lookup?id=1880137121&country=vn) | [L31; 6](https://lrclib.net/api/get/34297390) |
| 15 | INTL | Three Little Birds — Bob Marley & The Wailers | [Apple](https://itunes.apple.com/lookup?id=1469575900&country=us) | — |
| 16 | VN | Cứ Chill Thôi — Chillies, SUNI Hạ Linh & Rhymastic | [Apple](https://itunes.apple.com/lookup?id=1522914058&country=vn) | [L3; 6](https://lrclib.net/api/get/37995295) |
| 17 | INTL | Low — Flo Rida | [Deezer](https://api.deezer.com/track/577813412) | — |
| 18 | INTL | Can't Buy Me Love — The Beatles | [Apple](https://itunes.apple.com/lookup?id=1440833543&country=us) | [L18; 8](https://lrclib.net/api/get/7376506) |

## `tie`

Two players share the result. Duets, pairs and songs about being better together.

| # | Market | Title — artist | Recording | Excerpt (line; words) |
|---:|---|---|---|---|
| 1 | VN | Có Em — Madihu & Low G. | [Apple](https://itunes.apple.com/lookup?id=1637038497&country=vn) | — |
| 2 | INTL | Count on Me — Bruno Mars | [Deezer](https://api.deezer.com/track/8011857) | [L11; 9](https://lrclib.net/api/get/3725274) |
| 3 | INTL | With Or Without You — U2 | [Deezer](https://api.deezer.com/track/366440311) | — |
| 4 | VN | Chuyện Đôi Ta — Emcee L (Da LAB) feat. Muộii (Starry Night) | [Apple](https://itunes.apple.com/lookup?id=1597096019&country=vn) | [L16; 7](https://lrclib.net/api/get/9556986) |
| 5 | INTL | Lean on Me — Bill Withers | [Deezer](https://api.deezer.com/track/7634915) | — |
| 6 | INTL | Perfect — Ed Sheeran | [Deezer](https://api.deezer.com/track/142986206) | [L13; 6](https://lrclib.net/api/get/8244758) |
| 7 | VN | Ta Là Của Nhau — Đông Nhi feat. Ông Cao Thắng | [Apple](https://itunes.apple.com/lookup?id=1598079381&country=vn) | — |
| 8 | INTL | Better Together — Jack Johnson | [Deezer](https://api.deezer.com/track/2320086) | [L22; 7](https://lrclib.net/api/get/13343) |
| 9 | VN | Chúng Ta Của Hiện Tại — Sơn Tùng M-TP | [Apple](https://itunes.apple.com/lookup?id=1748524363&country=vn) | — |
| 10 | INTL | It Takes Two — Rob Base & DJ EZ Rock | [Deezer](https://api.deezer.com/track/78034213) | [L6; 9](https://lrclib.net/api/get/1973816) |
| 11 | INTL | We Go Together — John Travolta & Olivia Newton-John | [Deezer](https://api.deezer.com/track/781563242) | — |
| 12 | VN | Mình Cùng Nhau Đóng Băng — Thùy Chi | [LRCLIB](https://lrclib.net/api/get/23723854) | [L12; 8](https://lrclib.net/api/get/23723854) |
| 13 | INTL | Don't Go Breaking My Heart — Elton John & Kiki Dee | [Deezer](https://api.deezer.com/track/1162676) | — |
| 14 | VN | Đưa Nhau Đi Trốn (Chill Version) — Đen & Linh Cáo | [Apple](https://itunes.apple.com/lookup?id=1637380023&country=vn) | [L9; 9](https://lrclib.net/api/get/34266601) |
| 15 | INTL | Come Together — The Beatles | [Deezer](https://api.deezer.com/track/116348452) | — |
| 16 | VN | Người Im Lặng Gặp Người Hay Nói — HIEUTHUHAI | [Apple](https://itunes.apple.com/lookup?id=1881601467&country=vn) | [L27; 7](https://lrclib.net/api/get/30822384) |
| 17 | INTL | Meant to Be — Bebe Rexha feat. Florida Georgia Line | [Deezer](https://api.deezer.com/track/391786232) | — |
| 18 | INTL | BIRDS OF A FEATHER — Billie Eilish | [Deezer](https://api.deezer.com/track/2801558052) | [L10; 8](https://lrclib.net/api/get/9181702) |

## `coopWon`

The whole table gets the win: solidarity first, celebration second.

| # | Market | Title — artist | Recording | Excerpt (line; words) |
|---:|---|---|---|---|
| 1 | VN | Nối Vòng Tay Lớn — Khánh Ly | [Apple](https://itunes.apple.com/lookup?id=1745161870&country=vn) | — |
| 2 | INTL | We Will Rock You — Queen | [Deezer](https://api.deezer.com/track/4092312801) | [L6; 6](https://lrclib.net/api/get/25937959) |
| 3 | VN | Tình Bạn Diệu Kỳ — Ricky Star, AMEE & Lăng LD | [Apple](https://itunes.apple.com/lookup?id=1759197153&country=vn) | — |
| 4 | INTL | We're All In This Together — High School Musical Cast | [Deezer](https://api.deezer.com/track/4242714) | [L28; 9](https://lrclib.net/api/get/1725424) |
| 5 | INTL | Walking On Sunshine — Katrina and the Waves | [Apple](https://itunes.apple.com/lookup?id=724739482&country=us) | — |
| 6 | VN | Một Nhà — Da LAB | [Apple](https://itunes.apple.com/lookup?id=1426451877&country=vn) | [L1; 6](https://lrclib.net/api/get/3851753) |
| 7 | INTL | We Found Love — Rihanna feat. Calvin Harris | [Apple](https://itunes.apple.com/lookup?id=1440758945&country=us) | — |
| 8 | INTL | We Are Young — Fun. feat. Janelle Monáe | [Apple](https://itunes.apple.com/lookup?id=486040195&country=us) | [L17; 7](https://lrclib.net/api/get/1019260) |
| 9 | VN | Thanh Xuân — Da LAB | [Deezer](https://api.deezer.com/track/545121702) | — |
| 10 | INTL | High Hopes — Panic! At The Disco | [Deezer](https://api.deezer.com/track/516351532) | [L3; 9](https://lrclib.net/api/get/4454563) |
| 11 | VN | Việt Nam Ơi — Minh Beta | [Apple](https://itunes.apple.com/lookup?id=1765697563&country=vn) | — |
| 12 | INTL | Nothing's Gonna Stop Us Now — Starship | [Deezer](https://api.deezer.com/track/602137932) | [L17; 7](https://lrclib.net/api/get/7237654) |
| 13 | INTL | A Sky Full of Stars — Coldplay | [Deezer](https://api.deezer.com/track/78129603) | — |
| 14 | VN | Niềm Tin Chiến Thắng — Mỹ Tâm | [Apple](https://itunes.apple.com/lookup?id=1509168247&country=vn) | [L9; 9](https://lrclib.net/api/get/21945516) |
| 15 | INTL | Celebration — Kool & The Gang | [Deezer](https://api.deezer.com/track/95873824) | — |
| 16 | VN | Đi Để Trở Về — SOOBIN | [Apple](https://itunes.apple.com/lookup?id=1196167663&country=vn) | [L20; 6](https://lrclib.net/api/get/3852322) |
| 17 | INTL | I Gotta Feeling — The Black Eyed Peas | [Deezer](https://api.deezer.com/track/4619466) | — |
| 18 | INTL | Best Day Of My Life — American Authors | [Deezer](https://api.deezer.com/track/75711295) | [L49; 6](https://lrclib.net/api/get/7140539) |

## `coopLost`

The team lost together. Some songs sit with the disappointment; others call for another try.

| # | Market | Title — artist | Recording | Excerpt (line; words) |
|---:|---|---|---|---|
| 1 | VN | Bước Qua Mùa Cô Đơn — Vũ. | [Deezer](https://api.deezer.com/track/1168265492) | — |
| 2 | INTL | I Will Survive — Gloria Gaynor | [Deezer](https://api.deezer.com/track/725636482) | [L16; 7](https://lrclib.net/api/get/2251369) |
| 3 | INTL | Shake It Off — Taylor Swift | [Deezer](https://api.deezer.com/track/89077555) | — |
| 4 | VN | Ngày Chưa Giông Bão — Bùi Lan Hương | [Apple](https://itunes.apple.com/lookup?id=1439865072&country=vn) | [L14; 6](https://lrclib.net/api/get/1970468) |
| 5 | INTL | The Show Must Go On — Queen | [Deezer](https://api.deezer.com/track/4092326741) | — |
| 6 | VN | Nếu Ngày Ấy — SOOBIN | [Deezer](https://api.deezer.com/track/3595714182) | [L16; 8](https://lrclib.net/api/get/7145456) |
| 7 | INTL | Everybody Hurts — R.E.M. | [Deezer](https://api.deezer.com/track/121921372) | — |
| 8 | INTL | Bad Day — Daniel Powter | [Deezer](https://api.deezer.com/track/6685848) | [L19; 9](https://lrclib.net/api/get/7821321) |
| 9 | VN | Đừng Ai Nhắc Về Anh Ấy — Trà My Idol | [Apple](https://itunes.apple.com/lookup?id=1590524818&country=vn) | — |
| 10 | INTL | Tubthumping — Chumbawamba | [Deezer](https://api.deezer.com/track/3154917) | [L12; 6](https://lrclib.net/api/get/7704860) |
| 11 | VN | Lạ Lùng — Vũ. | [Deezer](https://api.deezer.com/track/835591032) | — |
| 12 | INTL | Try Again — Aaliyah | [Deezer](https://api.deezer.com/track/3380594501) | [L19; 7](https://lrclib.net/api/get/8187771) |
| 13 | INTL | Fix You — Coldplay | [Deezer](https://api.deezer.com/track/3106505) | — |
| 14 | VN | dự báo thời tiết hôm nay mưa — GREY D | [Deezer](https://api.deezer.com/track/2016905657) | [L9; 6](https://lrclib.net/api/get/13616490) |
| 15 | INTL | Don't Look Back in Anger — Oasis | [Deezer](https://api.deezer.com/track/15596504) | — |
| 16 | VN | Sau Tất Cả — Erik | [Apple](https://itunes.apple.com/lookup?id=1447959856&country=vn) | [L18; 8](https://lrclib.net/api/get/3851968) |
| 17 | INTL | the cure — Olivia Rodrigo | [Apple](https://itunes.apple.com/lookup?id=6779097756&country=us) | — |
| 18 | INTL | The Middle — Jimmy Eat World | [Deezer](https://api.deezer.com/track/623714212) | [L1; 6](https://lrclib.net/api/get/8279403) |

## `crowded`

A full table gets a party playlist: call-and-response hooks, group dances and singalongs.

| # | Market | Title — artist | Recording | Excerpt (line; words) |
|---:|---|---|---|---|
| 1 | VN | See Tình — Hoàng Thùy Linh | [Apple](https://itunes.apple.com/lookup?id=1610405000&country=vn) | — |
| 2 | INTL | Everybody (Backstreet's Back) — Backstreet Boys | [Deezer](https://api.deezer.com/track/15608663) | [L8; 6](https://lrclib.net/api/get/7838109) |
| 3 | INTL | Levitating — Dua Lipa | [Deezer](https://api.deezer.com/track/1124841682) | — |
| 4 | VN | Để Mị Nói Cho Mà Nghe — Hoàng Thùy Linh | [Apple](https://itunes.apple.com/lookup?id=1483801154&country=vn) | [L1; 6](https://lrclib.net/api/get/61) |
| 5 | INTL | APT. — ROSÉ & Bruno Mars | [Apple](https://itunes.apple.com/lookup?id=1773452221&country=us) | — |
| 6 | INTL | Get the Party Started — P!nk | [Deezer](https://api.deezer.com/track/655356162) | [L42; 6](https://lrclib.net/api/get/4633351) |
| 7 | VN | Đi Về Nhà — Đen & JustaTee | [Apple](https://itunes.apple.com/lookup?id=1545383723&country=vn) | — |
| 8 | INTL | Dancing Queen — ABBA | [Deezer](https://api.deezer.com/track/884025) | [L1; 6](https://lrclib.net/api/get/8157223) |
| 9 | INTL | Dynamite — BTS | [Deezer](https://api.deezer.com/track/1564465082) | — |
| 10 | VN | Kẻ Cắp Gặp Bà Già — Hoàng Thùy Linh feat. Binz | [Apple](https://itunes.apple.com/lookup?id=1483801464&country=vn) | [L14; 6](https://lrclib.net/api/get/5862052) |
| 11 | INTL | I Wanna Dance with Somebody (Who Loves Me) — Whitney Houston | [Deezer](https://api.deezer.com/track/4945407) | — |
| 12 | VN | Đi Đu Đưa Đi — Bích Phương | [Apple](https://itunes.apple.com/lookup?id=1749301492&country=vn) | [L12; 7](https://lrclib.net/api/get/1970592) |
| 13 | INTL | Uptown Funk — Mark Ronson & Bruno Mars | [Deezer](https://api.deezer.com/track/92734438) | — |
| 14 | INTL | September — Earth, Wind & Fire | [Deezer](https://api.deezer.com/track/487484142) | [L1; 8](https://lrclib.net/api/get/7195854) |
| 15 | VN | Sáng Mắt Chưa — Trúc Nhân | [Apple](https://itunes.apple.com/lookup?id=1794488361&country=vn) | — |
| 16 | INTL | Shut Up and Dance — WALK THE MOON | [Deezer](https://api.deezer.com/track/90326361) | [L4; 6](https://lrclib.net/api/get/5728916) |
| 17 | VN | Ngày Mai — Tóc Tiên | [Apple](https://itunes.apple.com/lookup?id=1474053143&country=vn) | — |
| 18 | INTL | Dance The Night — Dua Lipa | [Deezer](https://api.deezer.com/track/2373296475) | [L16; 7](https://lrclib.net/api/get/9301790) |

## `standard`

An ordinary game night: familiar company, small pleasures and memories to take home.

| # | Market | Title — artist | Recording | Excerpt (line; words) |
|---:|---|---|---|---|
| 1 | VN | Như Một Người Rưng — OSAD & Hà An Huy | [Apple](https://itunes.apple.com/lookup?id=6827404203&country=vn) | — |
| 2 | INTL | Good Riddance (Time of Your Life) — Green Day | [Deezer](https://api.deezer.com/track/778429) | [L11; 9](https://lrclib.net/api/get/3731452) |
| 3 | VN | Thức Giấc — Da LAB | [Deezer](https://api.deezer.com/track/1429796062) | — |
| 4 | INTL | Sunday Morning — Maroon 5 | [Apple](https://itunes.apple.com/lookup?id=1440851735&country=us) | [L16; 7](https://lrclib.net/api/get/15943) |
| 5 | INTL | Espresso — Sabrina Carpenter | [Deezer](https://api.deezer.com/track/2743578151) | — |
| 6 | VN | Ngày Đầu Tiên — Đức Phúc | [Deezer](https://api.deezer.com/track/1651204222) | [L14; 8](https://lrclib.net/api/get/22304186) |
| 7 | INTL | As It Was — Harry Styles | [Deezer](https://api.deezer.com/track/1703487577) | — |
| 8 | VN | Nàng Thơ — Hoàng Dũng | [Apple](https://itunes.apple.com/lookup?id=1633678083&country=vn) | [L22; 7](https://lrclib.net/api/get/2692263) |
| 9 | INTL | Best I Ever Had — Drake | [Deezer](https://api.deezer.com/track/633377802) | — |
| 10 | INTL | Here Comes the Sun — The Beatles | [Apple](https://itunes.apple.com/lookup?id=1441164589&country=us) | [L19; 6](https://lrclib.net/api/get/7277963) |
| 11 | VN | Bình Yên — Vũ. & Binz | [Apple](https://itunes.apple.com/lookup?id=1765099552&country=vn) | — |
| 12 | INTL | Good Life — OneRepublic | [Deezer](https://api.deezer.com/track/5425218) | [L14; 7](https://lrclib.net/api/get/1188592) |
| 13 | INTL | Viva La Vida — Coldplay | [Deezer](https://api.deezer.com/track/3157972) | — |
| 14 | VN | Mặt Trời Của Em — Phương Ly | [Apple](https://itunes.apple.com/lookup?id=1702589370&country=vn) | [L1; 6](https://lrclib.net/api/get/27197989) |
| 15 | INTL | I'm Yours — Jason Mraz | [Deezer](https://api.deezer.com/track/2686140) | — |
| 16 | VN | có hẹn với thanh xuân — MONSTAR, GREY D & VƯƠNG BÌNH | [Deezer](https://api.deezer.com/track/1434935322) | [L1; 9](https://lrclib.net/api/get/7146876) |
| 17 | INTL | Lovely Day — Bill Withers | [Deezer](https://api.deezer.com/track/70016835) | — |
| 18 | INTL | What A Wonderful World — Louis Armstrong | [Deezer](https://api.deezer.com/track/906625) | [L1; 8](https://lrclib.net/api/get/7894496) |

## Recheck the bank

From the repo root, run `node --import tsx --test src/lib/shareCard.test.ts` for the share-card integration tests. The following optional check reads the actual exported bank and the evidence table above. It checks all eight market splits locally, then fetches the 72 lyric records in order. It needs Node, the repo’s installed dependencies, Python 3 and network access; it prints counts, not lyrics. A network or rate-limit error is inconclusive, not a text match.

```sh
python3 - <<'PY'
import json, re, subprocess, time, urllib.request
from collections import Counter
from pathlib import Path

bank = json.loads(subprocess.check_output([
    'node', '--import', 'tsx', '--input-type=module', '-e',
    "import {musicBank} from './src/lib/shareCardMusic.ts'; console.log(JSON.stringify(musicBank))",
]))
seen, evidence = set(), {}
for line in Path('docs/share-card-music-sources.md').read_text(encoding='utf-8').splitlines():
    heading = re.fullmatch(r'## `(\w+)`', line)
    if heading:
        desk = heading[1]
    if re.match(r'^\| \d+ \|', line):
        slot, market, credit, catalog, witness = (s.strip() for s in line.strip('|').split('|'))
        evidence[desk, int(slot)] = market, credit, catalog, witness

checked = 0
assert len(bank) == 8 and len(evidence) == 144
for desk, entries in bank.items():
    assert Counter(e['musicMarket'] for e in entries) == {'VN': 7, 'INTL': 11}, desk
    for slot, entry in enumerate(entries, 1):
        market, credit, catalog, witness = evidence[desk, slot]
        title = entry['musicTitle']
        assert title.casefold() not in seen and market == entry['musicMarket']
        seen.add(title.casefold())
        assert credit == title + ' — ' + entry['musicArtist'] and 'https://' in catalog
        q = entry.get('musicQuote')
        if slot % 2:
            assert q is None and witness == '—'
            continue
        match = re.fullmatch(r'\[L(\d+); (\d+)\]\((https://lrclib\.net/api/get/\d+)\)', witness)
        assert match and 6 <= len(q.split()) == int(match[2]) <= 14, (desk, slot)
        request = urllib.request.Request(match[3], headers={'User-Agent': 'ShareCardMusicSourceAudit/1.0'})
        with urllib.request.urlopen(request, timeout=25) as response:
            record = json.load(response)
        assert q in record['plainLyrics'].splitlines()[int(match[1]) - 1], (desk, slot, title)
        checked += 1
        time.sleep(1)
assert len(seen) == 144 and checked == 72
print(f'{len(seen)} distinct titles; {checked} exact excerpt matches')
PY
```
