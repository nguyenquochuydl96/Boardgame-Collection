import type { Desk } from './shareCardEditions';

export interface MusicEntry {
  musicTitle: string;
  musicArtist: string;
  musicMarket: 'VN' | 'INTL';
  musicQuote?: string;
}

// Short outcome-specific pools. No filler quota, editorial lead-in, or client-time lookup.
// Recording IDs and verbatim excerpt locators: docs/share-card-music-sources.md.
export const musicBank: Record<Desk, MusicEntry[]> = {
  close: [
    {musicTitle: "The Final Countdown", musicArtist: "Europe", musicMarket: "INTL"},
    {musicTitle: "Under Pressure", musicArtist: "Queen & David Bowie", musicMarket: "INTL"},
    {musicTitle: "Lose Yourself", musicArtist: "Eminem", musicMarket: "INTL", musicQuote: "This opportunity comes once in a lifetime"},
    {musicTitle: "Eye of the Tiger", musicArtist: "Survivor", musicMarket: "INTL", musicQuote: "It's the thrill of the fight"},
    {musicTitle: "Phút Giây Tỏa Sáng", musicArtist: "Đức Phúc", musicMarket: "VN"},
  ],
  blowout: [
    {musicTitle: "We Are the Champions", musicArtist: "Queen", musicMarket: "INTL"},
    {musicTitle: "Không Phải Dạng Vừa Đâu", musicArtist: "Sơn Tùng M-TP", musicMarket: "VN", musicQuote: "Tôi không phải dạng vừa đâu"},
    {musicTitle: "Another One Bites the Dust", musicArtist: "Queen", musicMarket: "INTL"},
    {musicTitle: "Unstoppable", musicArtist: "Sia", musicMarket: "INTL", musicQuote: "Yeah, I win every single game"},
    {musicTitle: "Remember the Name", musicArtist: "Fort Minor", musicMarket: "INTL", musicQuote: "And a hundred percent reason to remember the name"},
    {musicTitle: "On Top of the World", musicArtist: "Imagine Dragons", musicMarket: "INTL", musicQuote: "I'm on top of the world"},
  ],
  lowest: [
    {musicTitle: "Sống Đơn Giản Thôi", musicArtist: "Vy Oanh", musicMarket: "VN"},
    {musicTitle: "The Bare Necessities", musicArtist: "Phil Harris", musicMarket: "INTL"},
    {musicTitle: "Cheap Thrills", musicArtist: "Sia", musicMarket: "INTL"},
    {musicTitle: "Price Tag", musicArtist: "Jessie J", musicMarket: "INTL"},
  ],
  tie: [
    {musicTitle: "Why Can't We Be Friends?", musicArtist: "War", musicMarket: "INTL", musicQuote: "Why can't we be friends"},
    {musicTitle: "Cho Bạn Cho Tôi", musicArtist: "Lam Trường", musicMarket: "VN"},
    {musicTitle: "Tình Bạn Diệu Kỳ", musicArtist: "Ricky Star", musicMarket: "VN"},
    {musicTitle: "Count on Me", musicArtist: "Bruno Mars", musicMarket: "INTL"},
  ],
  coopWon: [
    {musicTitle: "We Will Rock You", musicArtist: "Queen", musicMarket: "INTL"},
    {musicTitle: "Nối Vòng Tay Lớn", musicArtist: "Khánh Ly", musicMarket: "VN"},
    {musicTitle: "Celebration", musicArtist: "Kool & The Gang", musicMarket: "INTL", musicQuote: "Celebrate good times, come on"},
    {musicTitle: "Niềm Tin Chiến Thắng", musicArtist: "Mỹ Tâm", musicMarket: "VN"},
  ],
  coopLost: [
    {musicTitle: "The Sound of Silence", musicArtist: "Simon & Garfunkel", musicMarket: "INTL", musicQuote: "Hello darkness, my old friend"},
    {musicTitle: "Bad Day", musicArtist: "Daniel Powter", musicMarket: "INTL", musicQuote: "You had a bad day"},
    {musicTitle: "Help!", musicArtist: "The Beatles", musicMarket: "INTL"},
    {musicTitle: "In the End", musicArtist: "Linkin Park", musicMarket: "INTL", musicQuote: "But in the end, it doesn't even matter"},
    {musicTitle: "Vì Tôi Còn Sống", musicArtist: "Tiên Tiên", musicMarket: "VN", musicQuote: "Cứ sai đi vì cuộc đời cho phép"},
    {musicTitle: "Đi Về Nhà", musicArtist: "Đen & JustaTee", musicMarket: "VN"},
  ],
  crowded: [
    {musicTitle: "Let's Get It Started", musicArtist: "Black Eyed Peas", musicMarket: "INTL", musicQuote: "Let's get it started, in here"},
    {musicTitle: "Get the Party Started", musicArtist: "P!nk", musicMarket: "INTL"},
    {musicTitle: "We Are Family", musicArtist: "Sister Sledge", musicMarket: "INTL"},
    {musicTitle: "We Like to Party!", musicArtist: "Vengaboys", musicMarket: "INTL"},
  ],
  standard: [
    {musicTitle: "One More Time", musicArtist: "Daft Punk", musicMarket: "INTL"},
    {musicTitle: "The Gambler", musicArtist: "Kenny Rogers", musicMarket: "INTL", musicQuote: "You got to know when to hold 'em"},
    {musicTitle: "Đi Để Trở Về", musicArtist: "SOOBIN", musicMarket: "VN", musicQuote: "Đi thật xa để trở về"},
    {musicTitle: "Feeling Good", musicArtist: "Nina Simone", musicMarket: "INTL"},
  ],
};
