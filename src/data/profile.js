// Chi sono, nella Home: nome e una riga in alto a sinistra, contatti in alto a destra
// (vedi src/components/Profile). Cliccando sul nome si apre la scheda "About me" (about),
// che ha la stessa forma delle schede dei progetti (vedi projects.js). Il sito è tutto in inglese.

const github = 'https://github.com/SposatoMatiasCarlos';
const linkedin = 'https://www.linkedin.com/in/matias-carlos-sposato-043724180/';
const email = 'matias.sposato2015@gmail.com';

// links: id sceglie l'icona (github, linkedin, mail) · label: nome letto dagli screen reader
// · title: suggerimento al passaggio del mouse
export const profile = {
  name: 'Matias Carlos Sposato',
  tagline: 'Computer Science and Finance Student',
  taglineShort: 'CS & Finance Student', // sugli schermi stretti

  links: [
    { id: 'github', label: 'GitHub', title: 'GitHub', href: github },
    { id: 'linkedin', label: 'LinkedIn', title: 'LinkedIn', href: linkedin },
    { id: 'mail', label: 'Email', title: email, href: `mailto:${email}` },
  ],
};

// Scheda "About me". tags: le tecnologie principali, prese da quelle dei progetti
// links: il primo è il pulsante in evidenza
export const about = {
  id: 'about',
  name: 'Matias Carlos Sposato',
  kind: 'About me',
  description:
    'I study Computer Science and Corporate Finance & Financial Markets. The projects around the rose go from smart contracts on Ethereum and aggregate computing in C++ to full-stack web apps and systems programming in C.',
  tagsLabel: 'Skills',
  tags: ['Java', 'C', 'C++', 'Python', 'TypeScript', 'Solidity', 'React', 'Spring Boot', 'PostgreSQL', 'pandas'],
  links: [
    { label: email, href: `mailto:${email}` },
    { label: 'LinkedIn', href: linkedin },
    { label: 'GitHub', href: github },
  ],
};
