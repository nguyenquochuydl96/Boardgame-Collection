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

const intl = (musicTitle: string, musicArtist: string): MusicEntry => ({ musicTitle, musicArtist, musicMarket: 'INTL' });
const vn = (musicTitle: string, musicArtist: string): MusicEntry => ({ musicTitle, musicArtist, musicMarket: 'VN' });

/** Only tracks whose title itself lands as a result-related table joke. */
export const musicBank: Record<Desk, MusicEntry[]> = {
  close: [intl('Under Pressure', 'Queen & David Bowie'), intl('The Final Countdown', 'Europe'), intl('The Chain', 'Fleetwood Mac'), vn('Chậm Lại Một Phút', 'Văn Mai Hương'), intl('In the End', 'Linkin Park'), intl('The Distance', 'CAKE')],
  blowout: [vn('Không Phải Dạng Vừa Đâu', 'Sơn Tùng M-TP'), intl('We Are the Champions', 'Queen'), intl('Hall of Fame', 'The Script'), intl('On Top Of The World', 'Imagine Dragons'), intl('Another One Bites the Dust', 'Queen'), vn('Đường Đến Ngày Vinh Quang', 'Bức Tường')],
  lowest: [intl('Less Than Zero', 'The Weeknd'), intl('Low', 'Flo Rida'), intl('A Little Less Conversation', 'Elvis Presley'), vn('Sáng Mắt Chưa', 'Trúc Nhân'), intl('The Less I Know The Better', 'Tame Impala'), vn('Đi Về Nhà', 'Đen & JustaTee')],
  tie: [intl('Why Can’t We Be Friends?', 'War'), vn('Tình Bạn Diệu Kỳ', 'Ricky Star'), intl('It Takes Two', 'Rob Base & DJ EZ Rock'), intl('Come Together', 'The Beatles'), intl('The Winner Takes It All', 'ABBA'), vn('Người Im Lặng Gặp Người Hay Nói', 'HIEUTHUHAI')],
  coopWon: [intl('We Will Rock You', 'Queen'), intl('Eye of the Tiger', 'Survivor'), vn('Tình Bạn Diệu Kỳ', 'Ricky Star'), intl('All I Do Is Win', 'DJ Khaled'), intl('We’re All In This Together', 'High School Musical Cast'), vn('Không Phải Dạng Vừa Đâu', 'Sơn Tùng M-TP')],
  coopLost: [intl('The Sound of Silence', 'Simon & Garfunkel'), intl('Bad Day', 'Daniel Powter'), intl('Help!', 'The Beatles'), vn('Vì Tôi Còn Sống', 'Tiên Tiên'), intl('Oops!... I Did It Again', 'Britney Spears'), vn('Đi Về Nhà', 'Đen & JustaTee')],
  crowded: [vn('Sáng Mắt Chưa', 'Trúc Nhân'), intl('Seven Nation Army', 'The White Stripes'), intl('The Chain', 'Fleetwood Mac'), vn('Không Phải Dạng Vừa Đâu', 'Sơn Tùng M-TP'), intl('Why Can’t We Be Friends?', 'War'), vn('Tình Bạn Diệu Kỳ', 'Ricky Star')],
  standard: [intl('The Gambler', 'Kenny Rogers'), intl('Poker Face', 'Lady Gaga'), vn('Không Phải Dạng Vừa Đâu', 'Sơn Tùng M-TP'), intl('I Did It My Way', 'Frank Sinatra'), intl('Seven Nation Army', 'The White Stripes'), vn('Sáng Mắt Chưa', 'Trúc Nhân')],
};

/** Context tracks take precedence over a broad desk when a context issue prints. */
export const contextMusic: Record<ContextPool, MusicEntry[]> = {
  negativeLast: [intl('The Sound of Silence', 'Simon & Garfunkel'), intl('Bad Day', 'Daniel Powter'), intl('Help!', 'The Beatles'), vn('Đi Về Nhà', 'Đen & JustaTee'), intl('Oops!... I Did It Again', 'Britney Spears'), intl('Free Fallin’', 'Tom Petty')],
  marathon: [intl('I Want to Break Free', 'Queen'), intl('Time After Time', 'Cyndi Lauper'), intl('Closing Time', 'Semisonic'), intl('Wake Me Up When September Ends', 'Green Day'), vn('Chạy Ngay Đi', 'Sơn Tùng M-TP'), vn('Đi Về Nhà', 'Đen & JustaTee')],
  streak: [intl('Another One Bites the Dust', 'Queen'), intl('Unstoppable', 'Sia'), intl('All I Do Is Win', 'DJ Khaled'), vn('Không Phải Dạng Vừa Đâu', 'Sơn Tùng M-TP'), intl('Can’t Stop', 'Red Hot Chili Peppers'), vn('Sáng Mắt Chưa', 'Trúc Nhân')],
  record: [intl('Hall of Fame', 'The Script'), intl('Remember the Name', 'Fort Minor'), intl('On Top Of The World', 'Imagine Dragons'), intl('The Best', 'Tina Turner'), vn('Đường Đến Ngày Vinh Quang', 'Bức Tường'), vn('Không Phải Dạng Vừa Đâu', 'Sơn Tùng M-TP')],
  blitz: [intl('Don’t Stop Me Now', 'Queen'), vn('Chạy Ngay Đi', 'Sơn Tùng M-TP'), intl('Too Fast for Love', 'Mötley Crüe'), intl('Speed of Sound', 'Coldplay'), intl('The Final Countdown', 'Europe'), vn('Chậm Lại Một Phút', 'Văn Mai Hương')],
  duel: [intl('Eye of the Tiger', 'Survivor'), intl('Poker Face', 'Lady Gaga'), intl('The Winner Takes It All', 'ABBA'), intl('Seven Nation Army', 'The White Stripes'), intl('Sorry Not Sorry', 'Demi Lovato'), vn('Không Phải Dạng Vừa Đâu', 'Sơn Tùng M-TP')],
};
