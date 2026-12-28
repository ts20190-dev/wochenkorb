import type { Card } from './engine';

type MediaDemo = [title: string, context: string, clues: [string, string, string, string], aliases?: string[]];

const songs: MediaDemo[] = [
  ['99 Luftballons','Nena · 1983',[
    'Der Song erschien zuerst auf Deutsch.',
    'Die Geschichte beginnt mit harmlosen Objekten am Himmel.',
    'Das Militär hält sie für eine Bedrohung.',
    'Nena singt über fast hundert Ballons.',
  ],['99 Red Balloons','Neunundneunzig Luftballons']],
  ['Wannabe','Spice Girls · 1996',[
    'Der Song war die Debütsingle einer britischen Gruppe.',
    'Die Gruppe hatte fünf Mitglieder mit Spitznamen.',
    'Im Song gehört die Freundesgruppe zur Bedingung für eine Beziehung.',
    'Der bekannteste Hit der Spice Girls von 1996 ist gesucht.',
  ]],
  ['Around the World','Daft Punk · 1997',[
    'Der Song erschien auf dem Album Homework.',
    'Das Video inszeniert mehrere Gruppen mit jeweils eigenen Tanzbewegungen.',
    'Er stammt von einem französischen Elektro-Duo.',
    'Der englische Titel beschreibt eine Reise rund um den Globus.',
  ]],
  ['Hey Ya!','Outkast · 2003',[
    'Der Song ist Teil eines Doppelalbums mit getrennten Beiträgen zweier Musiker.',
    'Im Video spielt der Sänger mehrere Mitglieder derselben Band.',
    'André 3000 singt über Zweifel an einer Beziehung.',
    'Der gesuchte Outkast-Hit hat einen kurzen Ausruf als Titel.',
  ]],
  ['Rollin’','Limp Bizkit · 2000',[
    'Der Song erschien im Jahr 2000 auf einem US-Nu-Metal-Album.',
    'Das Musikvideo zeigt die Band auf einem berühmten New Yorker Hochhaus.',
    'Fred Durst ist der Sänger.',
    'Gesucht ist der Limp-Bizkit-Hit mit einer verkürzten Form von „rolling“ als Titel.',
  ],['Rollin']],
  ['Poker Face','Lady Gaga · 2008',[
    'Der Song stammt vom Debütalbum The Fame.',
    'Das Musikvideo beginnt an einem Pool.',
    'Lady Gaga verwendet Kartenspielbegriffe für eine Beziehung.',
    'Gesucht ist der Ausdruck für ein unbewegtes Gesicht beim Pokern.',
  ]],
];

const films: MediaDemo[] = [
  ['Jumanji','1995',[
    'Eine der Hauptfiguren verschwindet als Kind für Jahrzehnte.',
    'Zwei Geschwister lösen in einem Haus eine Reihe gefährlicher Ereignisse aus.',
    'Ein Brettspiel lässt Tiere und andere Gefahren in die reale Welt gelangen.',
    'Robin Williams spielt Alan, der jahrelang in diesem Spiel festsaß.',
  ]],
  ['Truman Show','1998',[
    'Eine Hauptfigur lebt in einer ungewöhnlich perfekten Kleinstadt.',
    'Eine geplante Begegnung und ein technischer Fehler machen sie misstrauisch.',
    'Freunde und Familie sind Teil eines heimlich inszenierten Alltags.',
    'Jim Carrey spielt den unfreiwilligen Star einer TV-Sendung über sein Leben.',
  ],['Die Truman Show','The Truman Show']],
  ['Findet Nemo','2003',[
    'Ein Vater sucht seinen Sohn weit weg von zu Hause.',
    'Seine Begleiterin vergisst häufig, was gerade passiert ist.',
    'Der Sohn landet in einem Aquarium bei einem Zahnarzt.',
    'Pixar erzählt die Suche eines Clownfischs.',
  ],['Finding Nemo']],
  ['Speed','1994',[
    'Der Film spielt überwiegend in Los Angeles.',
    'Ein Polizist versucht, einen Erpresser aufzuhalten.',
    'Die Passagiere eines Busses dürfen unterwegs nicht aussteigen.',
    'Keanu Reeves und Sandra Bullock müssen einen Bus über 50 Meilen pro Stunde halten.',
  ]],
  ['Der Teufel trägt Prada','2006',[
    'Die Hauptfigur möchte journalistisch arbeiten.',
    'Sie bekommt eine Stelle, für die sich angeblich unzählige Menschen interessieren.',
    'Ihr Arbeitsplatz ist eine einflussreiche Modezeitschrift.',
    'Anne Hathaway spielt die Assistentin der gefürchteten Chefin von Meryl Streep.',
  ],['The Devil Wears Prada']],
  ['Die Unglaublichen','2004',[
    'Öffentliche Klagen haben eine ganze Berufsgruppe zum Aufhören gezwungen.',
    'Ein Vater nimmt heimlich wieder Aufträge an.',
    'Seine Kinder können sich unsichtbar machen oder unglaublich schnell laufen.',
    'Pixars Superheldenfamilie muss gemeinsam gegen ihren Bewunderer von früher antreten.',
  ],['The Incredibles','Die Unglaublichen – The Incredibles']],
];

function buildDemo(game: string, entries: MediaDemo[]): Card[] {
  return entries.map(([answer,explanation,clues,aliases],index)=>({
    id:'demo-'+game+'-'+index,game,prompt:game==='clip-song'?'Welcher Song ist das?':'Welcher Film ist das?',
    answer,explanation,clip:{clues,aliases:[answer,...(aliases || [])]},
  }));
}
export const demoMedia=[...buildDemo('clip-song',songs),...buildDemo('clip-film',films)];
