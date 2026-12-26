// Progetti mostrati nella Home: cliccandone uno si apre la sua scheda. Quelli con featured
// girano attorno al fiore quando si apre la cartella (i più corposi), nell'ordine della lista.
// title: scritta sulla nota · name: titolo della scheda · kind: sottotitolo
// repo: link al codice su GitHub
// page (facoltativo): chiave della pagina interna (vedi App.jsx) che mostra la GitHub Page
// del progetto, con pageLabel come testo del pulsante
export const projects = [
  {
    id: 'bkch',
    featured: true,
    title: 'bkch',
    name: 'bkch',
    kind: 'Decentralized crowdfunding',
    description:
      'An all-or-nothing crowdfunding dApp on Ethereum. A factory contract deploys campaigns with a goal and a deadline: backers pledge ERC-20 tokens and receive reward tokens if the goal is met, or get their money back if it isn’t. The Solidity contracts are built with Foundry and deployed on Sepolia, with a React frontend that connects through MetaMask.',
    tags: ['Solidity', 'Foundry', 'React', 'MetaMask'],
    repo: 'https://github.com/SposatoMatiasCarlos/bkch-crowdfunding',
    page: 'Bkch',
    pageLabel: 'Open the dApp',
  },
  {
    id: 'fcpp-leases',
    featured: true,
    title: 'fcpp leases',
    name: 'fcpp-leases',
    kind: 'Fault-tolerant task ownership',
    description:
      'A header-only C++ library for FCPP, the aggregate programming framework. It makes sure every task is worked on by exactly one device at a time and completed once: whoever holds a task renews a lease in the field every round, and if it fails the lease simply runs out and a neighbour resumes from the last checkpoint. No server, no synchronised clocks, no failure detector.',
    tags: ['C++', 'FCPP', 'Aggregate computing'],
    repo: 'https://github.com/SposatoMatiasCarlos/fcpp-leases',
    page: 'FcppLeases',
    pageLabel: 'Read the docs',
  },
  {
    id: 'educa-to',
    featured: true,
    title: 'educaTO',
    name: 'EducaTO',
    kind: 'Gamified learning platform',
    description:
      'A web app for learning by playing: learning paths made of lessons, articles and quizzes, with lives, victories and defeats along the way. A React and TypeScript frontend talks to a Spring Boot REST backend that keeps users and content in PostgreSQL.',
    tags: ['React', 'TypeScript', 'Spring Boot', 'PostgreSQL'],
    repo: 'https://github.com/SposatoMatiasCarlos/educa-to',
  },
  {
    id: 'mail',
    featured: true,
    title: 'mail service',
    name: 'Mail client & server',
    kind: 'Desktop apps on the MVC pattern',
    description:
      'Two JavaFX applications that talk over sockets with JSON messages. The server manages the users’ mailboxes, saves every message to file and logs connections and deliveries; the client reads, sends, replies to, forwards and deletes emails, checks the addresses and refreshes the inbox on its own.',
    tags: ['Java', 'JavaFX', 'MVC', 'Sockets'],
    repo: 'https://github.com/SposatoMatiasCarlos/mvc-mailservice',
  },
  {
    id: 'catering',
    featured: false,
    title: 'catering',
    name: 'CatERing',
    kind: 'Software analysis & design',
    description:
      'The event management of CatERing, a catering company’s back office, taken from requirements to code for the Software Application Development course: use cases, system sequence diagrams, operation contracts and design diagrams in UML, then a Java implementation with SQLite persistence and JUnit tests.',
    tags: ['Java', 'UML', 'SQLite', 'JUnit'],
    repo: 'https://github.com/SposatoMatiasCarlos/sas-project',
  },
  {
    id: 'ipc-office',
    featured: true,
    title: 'ipc office',
    name: 'Post office simulation',
    kind: 'Concurrent processes in C',
    description:
      'A post office simulated by cooperating processes. A director spawns the ticket dispenser, the operators and the users, which coordinate through System V shared memory, semaphores and message queues. The simulation runs day after day and collects statistics for every service, until time runs out or too many users are left waiting.',
    tags: ['C', 'System V IPC', 'Multiprocessing'],
    repo: 'https://github.com/SposatoMatiasCarlos/ipc-office',
  },
  {
    id: 'anime',
    featured: false,
    title: 'anime analysis',
    name: 'Anime data analysis',
    kind: 'Exploratory data analysis',
    description:
      'An analysis of a collection of anime datasets: titles, characters, users and staff. Jupyter notebooks clean the raw CSV files and turn statistics and charts made with pandas, seaborn and Plotly into a narrative report, written for the Human-Computer Interaction course.',
    tags: ['Python', 'pandas', 'Jupyter', 'Plotly'],
    repo: 'https://github.com/SposatoMatiasCarlos/hci-anime-analysis',
  },
  // Il sito già costruito sta in public/yachtsvoiliers: lo aggiorna `npm run pubblica` dalla cartella
  // del progetto (unity/YachtsVoiliers).
  {
    id: 'yachts-voiliers',
    featured: true,
    title: 'yachts voiliers',
    name: 'Yachts Voiliers',
    kind: 'Smart controls & custom boat consoles',
    description:
      'The new website for a business that fits smart controls and custom consoles on small and medium motorboats. A 3D boat, moored at night, runs behind the pages: its lights, engine, anchor and bilge pump can be tried live, by hand or by voice. A console drawn in CAD can be restyled piece by piece and, while scrolling, turns into the photo of the real one. In five languages. Work in progress.',
    tags: ['React', 'TypeScript', 'three.js', 'CadQuery'],
    links: [{ label: 'Open the site', href: '/yachtsvoiliers/' }],
  },
  // TEMPORANEO: anteprima del sito di Patrucitos. Per toglierlo basta cancellare questa voce e la
  // cartella public/patrucito, che contiene il sito già costruito.
  {
    id: 'patrucitos',
    featured: true,
    title: 'patrucitos',
    name: 'Patrucitos',
    kind: 'Handmade crochet & 3D prints',
    description:
      'The showcase of a small family workshop: crochet bags, crocheted toys and small 3D prints. A single cord, drawn in WebGL, writes the name and runs down the whole page. Colours, name keychains and photo lithophanes can be tried live. Work in progress.',
    tags: ['React', 'WebGL', 'Vite'],
    links: [{ label: 'Open the site', href: '/patrucito/' }],
  },
];
