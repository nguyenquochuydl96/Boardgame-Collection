import type { ContextPool, Desk } from './shareCardEditions';

export interface MusicEntry {
  musicTitle: string;
  musicArtist: string;
  musicMarket: 'VN' | 'INTL';
  /** Present only for source-audited lyrics. Title-only is safer than invented copy. */
  musicQuote?: string;
}

export const musicTrackKey = (track: Pick<MusicEntry, 'musicTitle' | 'musicArtist'>) =>
  `${track.musicArtist}::${track.musicTitle}`;

const intl = (musicTitle: string, musicArtist: string, musicQuote?: string): MusicEntry =>
  musicQuote ? { musicTitle, musicArtist, musicMarket: 'INTL', musicQuote } : { musicTitle, musicArtist, musicMarket: 'INTL' };
const vn = (musicTitle: string, musicArtist: string, musicQuote?: string): MusicEntry =>
  musicQuote ? { musicTitle, musicArtist, musicMarket: 'VN', musicQuote } : { musicTitle, musicArtist, musicMarket: 'VN' };

/** Curated outcome-specific tracks (globally unique across all 8 desks). */
export const musicBank: Record<Desk, MusicEntry[]> = {
  close: [
    intl('The Final Countdown', 'Europe'),
    intl('Under Pressure', 'Queen & David Bowie'),
    intl('Lose Yourself', 'Eminem', 'This opportunity comes once in a lifetime'),
    intl('In the End', 'Linkin Park', "But in the end, it doesn't even matter"),
    intl('The Distance', 'CAKE', 'Reluctantly crouched at the starting line'),
    vn('Chậm Lại Một Phút', 'Văn Mai Hương'),
    vn('Chỉ Một Đêm Nữa Thôi', 'RPT MCK & tlinh', 'Xung quanh là bao nhiêu cạm bẫy'),
  ],
  blowout: [
    intl('We Are the Champions', 'Queen', 'We are the champions, my friends'),
    vn('Không Phải Dạng Vừa Đâu', 'Sơn Tùng M-TP', 'Tôi không phải dạng vừa đâu'),
    intl('Another One Bites the Dust', 'Queen'),
    intl('Unstoppable', 'Sia', 'Yeah, I win every single game'),
    intl('The Winner Takes It All', 'ABBA', 'So the winner takes it all'),
    intl('Remember the Name', 'Fort Minor', 'And a hundred percent reason to remember the name'),
    vn('Đường Đến Ngày Vinh Quang', 'Bức Tường', 'Đường đến những ngày vinh quang'),
  ],
  lowest: [
    intl('Less Than Zero', 'The Weeknd'),
    intl('Low', 'Flo Rida'),
    intl('The Less I Know The Better', 'Tame Impala'),
    intl('Price Tag', 'Jessie J', "It's not about the money, money, money"),
    intl('A Little Less Conversation', 'Elvis Presley', 'A little less conversation, a little more action, please'),
    vn('Trốn Tìm', 'Đen'),
  ],
  tie: [
    intl("Why Can't We Be Friends?", 'War', "Why can't we be friends"),
    intl('It Takes Two', 'Rob Base & DJ EZ Rock', 'It takes two to make a thing go right'),
    intl('Count on Me', 'Bruno Mars', 'You can count on me like one, two, three'),
    intl('Better Together', 'Jack Johnson', "Yeah, it's always better when we're together"),
    vn('Tình Bạn Diệu Kỳ', 'Ricky Star'),
    vn('Người Im Lặng Gặp Người Hay Nói', 'HIEUTHUHAI', 'Người im lặng gặp người hay nói'),
  ],
  coopWon: [
    intl('We Will Rock You', 'Queen', 'We will, we will rock you'),
    intl('Celebration', 'Kool & The Gang', 'Celebrate good times, come on'),
    intl("We're All In This Together", 'High School Musical Cast', 'And it shows when we stand, hand in hand'),
    intl('High Hopes', 'Panic! At The Disco', 'Had to have high, high hopes for a living'),
    intl("Nothing's Gonna Stop Us Now", 'Starship', 'And we can build this dream together'),
    vn('Một Nhà', 'Da LAB', 'Khi hai ta về một nhà'),
  ],
  coopLost: [
    intl('The Sound of Silence', 'Simon & Garfunkel', 'Hello darkness, my old friend'),
    intl('Bad Day', 'Daniel Powter', 'You had a bad day'),
    intl('Help!', 'The Beatles'),
    intl('Tubthumping', 'Chumbawamba', "You're never gonna keep me down"),
    intl('Try Again', 'Aaliyah', 'Then dust yourself off and try again'),
    vn('Vì Tôi Còn Sống', 'Tiên Tiên', 'Cứ sai đi vì cuộc đời cho phép'),
    vn('Đi Về Nhà', 'Đen & JustaTee'),
  ],
  crowded: [
    intl("Let's Get It Started", 'Black Eyed Peas', "Let's get it started, in here"),
    intl('Get the Party Started', 'P!nk', 'Get this party started right now'),
    intl('We Like to Party!', 'Vengaboys'),
    intl('We Are Family', 'Sister Sledge'),
    vn('Sáng Mắt Chưa', 'Trúc Nhân'),
    vn('Để Mị Nói Cho Mà Nghe', 'Hoàng Thùy Linh', 'Để Mị nói cho mà nghe'),
  ],
  standard: [
    intl('The Gambler', 'Kenny Rogers', "You got to know when to hold 'em"),
    intl('One More Time', 'Daft Punk'),
    intl('Poker Face', 'Lady Gaga'),
    intl('My Way', 'Frank Sinatra'),
    intl('Seven Nation Army', 'The White Stripes'),
    vn('Bài Này Chill Phết', 'Đen & MIN'),
  ],
};

/** Context tracks take precedence over the broad desk when a context issue prints. */
export const contextMusic: Record<ContextPool, MusicEntry[]> = {
  negativeLast: [
    intl('The Sound of Silence', 'Simon & Garfunkel', 'Hello darkness, my old friend'),
    intl('Bad Day', 'Daniel Powter', 'You had a bad day'),
    intl('Help!', 'The Beatles'),
    intl('Oops!... I Did It Again', 'Britney Spears'),
    intl("Free Fallin'", 'Tom Petty'),
    vn('Đi Về Nhà', 'Đen & JustaTee'),
  ],
  marathon: [
    intl('I Want to Break Free', 'Queen'),
    intl('Time After Time', 'Cyndi Lauper'),
    intl('Closing Time', 'Semisonic'),
    intl('Wake Me Up When September Ends', 'Green Day'),
    vn('Chạy Ngay Đi', 'Sơn Tùng M-TP'),
    vn('Đi Về Nhà', 'Đen & JustaTee'),
  ],
  streak: [
    intl('Unstoppable', 'Sia', 'Yeah, I win every single game'),
    intl('Another One Bites the Dust', 'Queen'),
    intl('All I Do Is Win', 'DJ Khaled'),
    intl("Can't Stop", 'Red Hot Chili Peppers'),
    vn('Không Phải Dạng Vừa Đâu', 'Sơn Tùng M-TP', 'Tôi không phải dạng vừa đâu'),
    vn('Sáng Mắt Chưa', 'Trúc Nhân'),
  ],
  record: [
    intl('Hall of Fame', 'The Script', 'Standing in the hall of fame'),
    intl('Remember the Name', 'Fort Minor', 'And a hundred percent reason to remember the name'),
    intl('On Top of the World', 'Imagine Dragons', "I'm on top of the world"),
    intl('The Best', 'Tina Turner'),
    vn('Đường Đến Ngày Vinh Quang', 'Bức Tường', 'Đường đến những ngày vinh quang'),
    intl('We Are the Champions', 'Queen', 'We are the champions, my friends'),
  ],
  blitz: [
    intl("Don't Stop Me Now", 'Queen', "I'm travelling at the speed of light"),
    intl('The Final Countdown', 'Europe'),
    intl('Speed of Sound', 'Coldplay'),
    intl('Too Fast for Love', 'Mötley Crüe'),
    vn('Chạy Ngay Đi', 'Sơn Tùng M-TP'),
    vn('Chậm Lại Một Phút', 'Văn Mai Hương'),
  ],
  duel: [
    intl('Eye of the Tiger', 'Survivor', "It's the thrill of the fight"),
    intl('The Winner Takes It All', 'ABBA', 'So the winner takes it all'),
    intl('Poker Face', 'Lady Gaga'),
    intl('Seven Nation Army', 'The White Stripes'),
    vn('Người Im Lặng Gặp Người Hay Nói', 'HIEUTHUHAI', 'Người im lặng gặp người hay nói'),
    intl('The Chain', 'Fleetwood Mac', 'We would never break the chain'),
  ],
};
