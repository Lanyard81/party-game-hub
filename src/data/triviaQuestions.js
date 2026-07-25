// Default trivia question bank: 5 categories x 10 questions = 50 questions.
// A game uses 3 rounds of 10 — either the first 3 categories in order,
// or 3 random categories when "Randomise" is on in Settings.

export const CATEGORIES = [
  "General Knowledge",
  "Pop Culture",
  "Science & Nature",
  "History",
  "Sport & Geography",
];

const q = (text, options, correctIndex) => ({ text, options, correctIndex });

export const TRIVIA_BANK = {
  "General Knowledge": [
    q("What is the capital of Australia?", ["Sydney", "Melbourne", "Canberra", "Brisbane"], 2),
    q("How many sides does a hexagon have?", ["5", "6", "7", "8"], 1),
    q("What is the largest ocean on Earth?", ["Atlantic", "Indian", "Arctic", "Pacific"], 3),
    q("Which planet is known as the Red Planet?", ["Venus", "Mars", "Jupiter", "Saturn"], 1),
    q("What is the currency of Japan?", ["Won", "Yuan", "Yen", "Ringgit"], 2),
    q("How many continents are there?", ["5", "6", "7", "8"], 2),
    q("What gas do plants primarily absorb from the air?", ["Oxygen", "Nitrogen", "Carbon dioxide", "Hydrogen"], 2),
    q("What is the tallest mountain in the world?", ["K2", "Kilimanjaro", "Everest", "Denali"], 2),
    q("Which organ pumps blood around the body?", ["Liver", "Heart", "Kidney", "Lungs"], 1),
    q("What is the freezing point of water in Celsius?", ["-1°C", "0°C", "1°C", "10°C"], 1),
  ],
  "Pop Culture": [
    q("Which streaming platform released 'Stranger Things'?", ["Disney+", "Netflix", "Hulu", "Prime Video"], 1),
    q("Who played Iron Man in the Marvel Cinematic Universe?", ["Chris Evans", "Chris Hemsworth", "Robert Downey Jr.", "Mark Ruffalo"], 2),
    q("What is the best-selling video game of all time?", ["Tetris", "Minecraft", "GTA V", "Fortnite"], 1),
    q("Which artist released the album '1989'?", ["Ariana Grande", "Taylor Swift", "Katy Perry", "Adele"], 1),
    q("In 'The Simpsons', what is the name of the family dog?", ["Snowball", "Santa's Little Helper", "Scruffy", "Bart Jr."], 1),
    q("Which app popularised short-form vertical video?", ["Snapchat", "TikTok", "Vine", "Instagram"], 1),
    q("Who directed the 'Lord of the Rings' film trilogy?", ["James Cameron", "Peter Jackson", "Steven Spielberg", "George Lucas"], 1),
    q("What colour is Pikachu?", ["Blue", "Red", "Yellow", "Green"], 2),
    q("Which reality show is famous for the phrase 'You're fired'?", ["Big Brother", "Survivor", "The Apprentice", "Shark Tank"], 2),
    q("Which Australian soap opera launched Kylie Minogue's career?", ["Home and Away", "Neighbours", "Prisoner", "Blue Heelers"], 1),
  ],
  "Science & Nature": [
    q("What is the chemical symbol for gold?", ["Go", "Gd", "Au", "Ag"], 2),
    q("How many bones are in the adult human body?", ["186", "206", "226", "246"], 1),
    q("What is the powerhouse of the cell?", ["Nucleus", "Ribosome", "Mitochondria", "Golgi body"], 2),
    q("Which animal is the largest mammal on Earth?", ["African elephant", "Blue whale", "Giraffe", "Polar bear"], 1),
    q("What force keeps planets in orbit around the sun?", ["Magnetism", "Gravity", "Friction", "Inertia"], 1),
    q("How many chambers does a human heart have?", ["2", "3", "4", "5"], 2),
    q("What is the most abundant gas in Earth's atmosphere?", ["Oxygen", "Carbon dioxide", "Nitrogen", "Hydrogen"], 2),
    q("Which native Australian mammal lays eggs?", ["Koala", "Platypus", "Wombat", "Kangaroo"], 1),
    q("What is the hardest natural substance on Earth?", ["Gold", "Quartz", "Diamond", "Iron"], 2),
    q("How many legs does a spider have?", ["6", "8", "10", "12"], 1),
  ],
  "History": [
    q("In what year did World War II end?", ["1943", "1945", "1947", "1950"], 1),
    q("Who was the first Prime Minister of Australia?", ["Robert Menzies", "Edmund Barton", "Alfred Deakin", "John Curtin"], 1),
    q("Which ancient civilisation built the pyramids of Giza?", ["Romans", "Greeks", "Egyptians", "Mayans"], 2),
    q("In what year did the First Fleet arrive in Australia?", ["1770", "1788", "1801", "1815"], 1),
    q("Who was the first person to walk on the Moon?", ["Buzz Aldrin", "Yuri Gagarin", "Neil Armstrong", "John Glenn"], 2),
    q("Which wall fell in 1989, symbolising the end of the Cold War?", ["Great Wall of China", "Berlin Wall", "Hadrian's Wall", "Western Wall"], 1),
    q("Who wrote the Australian Constitution's foundational drafts alongside others at the 1890s conventions?", ["Andrew Fisher", "Samuel Griffith", "Billy Hughes", "Joseph Lyons"], 1),
    q("Which empire was ruled by Julius Caesar?", ["Ottoman", "Roman", "Persian", "Byzantine"], 1),
    q("What year did Australia become a federation?", ["1888", "1901", "1911", "1927"], 1),
    q("Which event started World War I in 1914?", ["Bombing of Pearl Harbor", "Assassination of Archduke Franz Ferdinand", "Invasion of Poland", "Treaty of Versailles"], 1),
  ],
  "Sport & Geography": [
    q("How many players are on an AFL team on the field at once?", ["11", "13", "15", "18"], 3),
    q("Which country hosted the 2000 Summer Olympics?", ["USA", "Australia", "Greece", "China"], 1),
    q("What is the longest river in the world?", ["Amazon", "Nile", "Yangtze", "Mississippi"], 1),
    q("Which country has the largest population in the world?", ["USA", "India", "China", "Indonesia"], 1),
    q("In tennis, what is a score of zero called?", ["Deuce", "Love", "Ace", "Fault"], 1),
    q("Which desert is the largest hot desert in the world?", ["Gobi", "Kalahari", "Sahara", "Mojave"], 2),
    q("How many players are on a standard soccer team on the field?", ["9", "10", "11", "12"], 2),
    q("Which Australian state is Uluru located in?", ["Western Australia", "South Australia", "Northern Territory", "Queensland"], 2),
    q("In which sport would you perform a 'slam dunk'?", ["Volleyball", "Basketball", "Netball", "Handball"], 1),
    q("What is the smallest country in the world by area?", ["Monaco", "San Marino", "Vatican City", "Liechtenstein"], 2),
  ],
};

export function getShuffled(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Builds a 3-round question set (10 per round) from the bank.
 * @param {boolean} randomise - if true, picks 3 random categories (in random order)
 *   and shuffles question order within each. If false, uses the first 3 categories
 *   in the fixed order defined above, in bank order.
 */
export function buildTriviaGame(randomise) {
  const categories = randomise
    ? getShuffled(CATEGORIES).slice(0, 3)
    : CATEGORIES.slice(0, 3);

  return categories.map((category) => {
    const questions = TRIVIA_BANK[category];
    const ordered = randomise ? getShuffled(questions) : questions;
    return {
      category,
      questions: ordered.map((qn, idx) => ({
        id: `${category}-${idx}`,
        ...qn,
      })),
    };
  });
}
