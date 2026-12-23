import type { Fiche } from './moteur';

/**
 * Back office, in English: the same cards as BASE_GESTION (same ids, actions and rights),
 * with English keywords so that questions asked in English find them.
 */
export const BASE_GESTION_EN: Fiche[] = [
  {
    id: 'presentation',
    titre: 'What can I do in the back office?',
    mots: ['back office', 'features', 'help', 'overview', 'what can i do', 'what is it for', 'menu', 'start', 'getting started'],
    reponse: [
      'The back office runs all of BENIME’s activity, grouped in the menu on the left:',
      '• Activity: dashboard, subscribers, pickup requests, collections, daily schedule, payments.',
      '• Site and areas: communes served and messages received, projects, team shown on the site.',
      '• Administration: field team, fleet and equipment, settings (rates, currencies, roles).',
      'What you see depends on your role. Ask me about a page, or follow the guided tour.',
    ],
    action: { libelle: 'Start the guided tour', cible: 'visite' },
  },
  {
    id: 'visite',
    titre: 'How do I replay the guided tour?',
    mots: ['guided tour', 'tour', 'tutorial', 'guide', 'discover', 'walkthrough', 'onboarding'],
    reponse: ['The guided tour shows each page step by step. It starts by itself the first time you sign in; you can replay it at any time from here or from “My account”. Each page also has a “Page guide” button next to its title.'],
    action: { libelle: 'Start the guided tour', cible: 'visite' },
  },
  {
    id: 'roles',
    titre: 'Who has access to what?',
    mots: ['role', 'roles', 'position', 'access', 'permissions', 'rights', 'administrator', 'supervisor', 'collections agent', 'driver', 'collector', 'sales agent', 'create role', 'new role'],
    reponse: [
      'Each person has a role. A role has a function (office, driver, collector, collections, supervisor) and permissions: the pages it sees and the actions it can take.',
      'Starting roles: Administrator (everything), Supervisor, Driver, Collector, Collections agent and Sales agent (subscribers, requests, areas, payments). All can be edited, except Administrator.',
      'Settings › Roles: “New role” creates one, “Edit” changes its permissions. The change applies right away. Each person’s role is chosen in Field team.',
    ],
    action: { libelle: 'Open the roles', cible: 'page:reglages:roles' },
  },
  {
    id: 'tableau',
    titre: 'What is the dashboard for?',
    mots: ['dashboard', 'home', 'figures', 'summary', 'indicators', 'statistics', 'to do', 'alerts'],
    reponse: [
      'The dashboard first shows what needs action: requests received, sign-ups to approve, pickups to approve, transfers to reconcile, vehicles broken down, reported issues, maintenance coming up, incomplete teams.',
      'Each card opens the right page, already filtered. Amounts are shown in the default currency (Settings › Currencies).',
    ],
    action: { libelle: 'Open the dashboard', cible: 'page:tableau' },
  },
  {
    id: 'ajouter-abonne',
    titre: 'How do I add a subscriber?',
    mots: ['add subscriber', 'new subscriber', 'sign up', 'register', 'create subscriber', 'household', 'new customer', 'customer'],
    reponse: [
      'Subscribers page › “+ Add a subscriber”. Enter the household name, phone, commune, neighbourhood, street and plot (and a landmark).',
      'Then choose the plan. For monthly, enter the number of collections per week and the pickup days. The subscriber type (Household, Apartment, School…) pre-fills the price, which can still be changed in FC or USD. Types are managed in Settings › Rates.',
      'The account is active right away: the subscriber gets a welcome SMS with their number (MN-…) and can sign in with their phone. Only a supervisor chooses the pickup team.',
      'A commune not served yet is accepted: the subscriber will be notified when the service opens.',
    ],
    action: { libelle: 'Open the subscribers', cible: 'page:abonnes' },
  },
  {
    id: 'valider',
    titre: 'How do I approve a sign-up?',
    mots: ['approve', 'approval', 'to approve', 'refuse sign up', 'account to approve', 'check address', 'validate'],
    reponse: [
      'Subscribers who sign up on their own wait in Subscribers › “To approve” tab. Open the record (click the number), check the address, then “Approve” (choosing the team) or “Refuse” with a reason.',
      'The subscriber is notified by SMS either way.',
    ],
    action: { libelle: 'See sign-ups to approve', cible: 'page:abonnes:A_VALIDER' },
    pour: ['abonnes.gerer'],
  },
  {
    id: 'chercher-abonne',
    titre: 'How do I find a subscriber?',
    mots: ['search', 'find', 'look up', 'find subscriber', 'subscriber record', 'subscriber number', 'area', 'commune', 'filter'],
    reponse: [
      'Subscribers page: type a name, a subscriber number, a phone or a street, then “Search”. The “Area” choice limits the list to one commune, with the number of subscribers in each.',
      'Click the number to open the record: pickups, requests, payments, credit, and changes (status, team, plan).',
    ],
    action: { libelle: 'Open the subscribers', cible: 'page:abonnes' },
  },
  {
    id: 'demandes',
    titre: 'How do I handle a pickup request?',
    mots: ['request', 'requests', 'extra pickup', 'schedule request', 'cancel request', 'refund', 'complete request'],
    reponse: [
      'Requests page: requests “to handle” come first. For each one: “Schedule” (day and team — the subscriber is notified by SMS), then “Complete” once done. “Cancel” refunds the credit taken.',
      'The “Area” choice shows the requests of one commune, with their number per commune.',
    ],
    action: { libelle: 'Open the requests', cible: 'page:demandes' },
    pour: ['demandes.voir'],
  },
  {
    id: 'tournees',
    titre: 'How do collections work?',
    mots: ['round details', 'collection', 'collections', 'evacuation', 'filter pickups', 'progress', 'vehicle trip', 'round', 'rounds', 'pickups of the day', 'prepare round', 'approve pickup', 'collection', 'round team', 'pickup days'],
    reponse: [
      'Collections › “Collections of the day”: choose the day then “Prepare today’s collection”. Each team has a card with its progress; “See details” opens its collection: team of the day, vehicle and trip, summary, reports and pickups.',
      'Pickups can be filtered by team, status, result, commune or subscriber. A supervisor approves or rejects the pickups done, one by one or all at once in the details.',
    ],
    action: { libelle: 'Open the collections', cible: 'page:tournees' },
    pour: ['tournees.gerer'],
  },
  {
    id: 'planning',
    titre: 'How do I prepare the daily schedule?',
    mots: ['schedule table', 'several teams', 'print schedule', 'excel schedule', 'week', 'several days', 'apply', 'schedule', 'daily schedule', 'assignment', 'assign', 'publish', 'notify', 'driver', 'collectors', 'vehicle of the day', 'copy schedule', 'roster'],
    reponse: [
      'Daily schedule: all the teams of a date. In “Table”, one line per team: vehicle, driver, supervisor, collectors, then “Save all”. Filters find a team, a person or the teams in draft.',
      '“Apply to other days” copies the schedule to a period (tick the days of the week). “Print” and “Excel” give the day’s sheet.',
      '“Publish and notify” sends an SMS to each person, who finds their day in the field app.',
    ],
    action: { libelle: 'Open the schedule', cible: 'page:planning' },
    pour: ['planning.gerer'],
  },
  {
    id: 'planning-vs-tournees',
    titre: 'What is the difference between schedule and collections?',
    mots: ['difference schedule rounds', 'schedule or round', 'schedule and rounds', 'difference'],
    reponse: [
      '• Daily schedule: who works and with which vehicle, published by SMS to the teams.',
      '• Collections: whom the team visits that day, the result of each pickup and its approval.',
      'Both pages are linked, on the same date.',
    ],
    pour: ['planning.gerer', 'tournees.gerer'],
  },
  {
    id: 'encaisser',
    titre: 'How do I collect a payment?',
    mots: ['collect payment', 'collect', 'cash', 'transfer', 'top up credit', 'payment', 'pay', 'dollars', 'usd', 'subscription month'],
    reponse: [
      'Payments › “+ Collect payment”: type the subscriber’s name or phone and pick them from the list. Say what the payment covers; for a subscription, the month (“Subscription · November 2026”). Then the amount, the currency and the method (cash or transfer).',
      'For a monthly subscriber, the current month and their agreed price are offered by default.',
      'Cash credits the subscriber right away. A transfer stays “to reconcile” until you find it on the statement.',
      'The currency comes from the list of currencies: the amount is converted to francs at today’s rate (credit is kept in francs) and the amount received is kept. In the field, the “Collect” tab does the same.',
    ],
    action: { libelle: 'Open the payments', cible: 'page:paiements' },
  },
  {
    id: 'rapprocher',
    titre: 'How do I reconcile a transfer?',
    mots: ['reconcile', 'reconciliation', 'transfer', 'bank statement', 'to reconcile', 'confirm payment'],
    reponse: ['Payments › “To reconcile” tab: when you see the transfer on the bank statement, confirm it; the credit is then added to the subscriber. A transfer you cannot find can be rejected.'],
    action: { libelle: 'See transfers to reconcile', cible: 'page:paiements:A_RAPPROCHER' },
    pour: ['paiements.rapprocher'],
  },
  {
    id: 'mobile-money',
    titre: 'How do subscribers pay online?',
    mots: ['mobile money', 'flexpay', 'airtel', 'orange money', 'm-pesa', 'mpesa', 'afrimoney', 'card', 'online payment'],
    reponse: [
      'From their area (Credit › Top up), with Airtel Money, Orange Money, M-Pesa, Afrimoney or bank card, through FlexPay. The credit is added as soon as FlexPay confirms the payment.',
      'These payments appear on the Payments page with their status.',
    ],
  },
  {
    id: 'zones',
    titre: 'How do I open a new commune?',
    mots: ['commune', 'area', 'areas', 'open commune', 'served', 'notify me', 'leads', 'contacts', 'site messages'],
    reponse: [
      'Areas and contacts: each commune has a status (closed, requests received, open). When you open a commune, you can notify by SMS the people who asked to be told; the site follows within a minute.',
      'The same page receives the messages from the site’s contact form, to handle.',
    ],
    action: { libelle: 'Open the areas', cible: 'page:zones' },
    pour: ['zones.voir'],
  },
  {
    id: 'realisations',
    titre: 'How do I publish a project on the site?',
    mots: ['project', 'projects', 'before after', 'photos', 'site', 'publish on site', 'our work'],
    reponse: ['Projects › “+ Add a project”: place, date, caption and two photos (before, after). It is created as a draft; “Publish” shows it on the site’s “Our achievements” page.'],
    action: { libelle: 'Open the projects', cible: 'page:realisations' },
    pour: ['site.gerer'],
  },
  {
    id: 'en-tant-que',
    titre: 'How do I sign in as a role or a subscriber?',
    mots: ['sign in as', 'log in as', 'impersonate', 'preview role', 'test role', 'subscriber space'],
    reponse: [
      'At the bottom of the menu, the “Sign in as…” icon (administrators only) opens a window: “Preview the role” shows the app with a role’s permissions, “Sign in” opens a team member’s account, and the “Subscribers” tab opens a subscriber’s space. A subscriber’s record also has “Open their space”.',
      'A yellow banner reminds you who you are viewing; “Back to my account” brings you back. The session lasts two hours at most, and the password cannot be changed during it.',
    ],
    pour: ['ADMIN'],
  },
  {
    id: 'canaux',
    titre: 'How do I choose SMS, WhatsApp or push notification?',
    mots: ['channel', 'channels', 'sms', 'whatsapp', 'push', 'notification', 'notifications', 'communication', 'send by'],
    pour: ['reglages.gerer'],
    reponse: [
      'In “Settings › Messages”, “Communication channels”: tick the channels BENIME uses (one, two or all three). Then, in the table, choose for each type of message (account, requests, payments, schedule, news…) which channel(s) it is sent by. “Save” applies it right away.',
      'A push notification only reaches people who turned it on on their phone (profile in the subscriber space, or “Me” in the field app). If nobody can be reached, the message can still go by SMS. Sign-in codes always go by SMS or WhatsApp.',
    ],
  },
  {
    id: 'ajouter-passages',
    titre: 'How do I add subscribers to a collection?',
    mots: ['add household', 'add subscriber', 'collection', 'collection schedule', 'stop', 'round', 'remove', 'add to schedule'],
    pour: ['tournees.gerer'],
    reponse: [
      'In “Collections”, choose the day, then “Add subscribers”: at the top (you choose the team), on the team’s card or in “See details”. Subscribers of the team and its commune are offered; the search finds any active subscriber without a stop that day. Tick them, then “Add”.',
      'A stop still “to do” is removed with “Remove” in the collection details. “Prepare the collection for this day” creates stops for all subscribers of the teams working that day at once.',
    ],
  },
  {
    id: 'modifier-abonne',
    titre: 'How do I edit or delete a subscriber?',
    mots: ['edit subscriber', 'delete subscriber', 'change phone', 'change address', 'details', 'contact details', 'cancel', 'erase'],
    pour: ['abonnes.gerer'],
    reponse: [
      'Open the subscriber’s record in “Subscribers”: “Edit details” changes the name, phone, commune, address, language and alerts; “Edit the subscription” changes the plan, price and days.',
      'A subscriber with no payment, stop or request can be deleted (“Delete subscriber”). If they have a history, cancel their subscription instead: the service stops and the history stays.',
    ],
  },
  {
    id: 'vente-fournitures',
    titre: 'How do I sell rubbish bags to a subscriber?',
    mots: ['bag', 'bags', 'rubbish bag', 'sell', 'sale', 'supply', 'supplies', 'uniform', 'polo', 'cap'],
    pour: ['parc.gerer'],
    reponse: [
      'In “Fleet and equipment › Equipment”, create an item in the “Supplies” category with its sale price (polo shirts and caps go in “Uniform”).',
      'Then “Sell to a subscriber”: subscriber number, quantity, and payment on the spot (a “supplies” payment is recorded) or from their credit. The items leave the stock.',
    ],
  },
  {
    id: 'notifications-direction',
    titre: 'Where can I see what the team changed in the fleet?',
    mots: ['notification', 'notifications', 'admin alert', 'change', 'log', 'fleet history', 'who changed'],
    pour: ['roles.gerer'],
    reponse: [
      'The “Notifications” page (Administration menu) lists every change to vehicles, maintenance, fuel fills and equipment made by someone other than you, with who and when. The badge in the menu counts new ones.',
    ],
  },
  {
    id: 'carte-abonnes',
    titre: 'How do I see subscribers on a map?',
    mots: ['map', 'geolocation', 'gps', 'location', 'locate', 'directions', 'coordinates'],
    reponse: [
      'In “Subscribers”, the “Map” button shows every subscriber whose location is known, with the same filters as the list. Tap a point to open their record.',
      'The location is recorded by the agent on site (“Save the location here” in the field app), by the subscriber from their space, or placed by the office: in the record, “Place on the map”. “Directions” opens the route to the entrance.',
    ],
  },
  {
    id: 'secteurs',
    titre: 'How do I give neighbourhoods and avenues to a team?',
    mots: ['sector', 'neighbourhood', 'neighborhood', 'quarter', 'avenue', 'avenues', 'team area', 'assign'],
    reponse: [
      'In “Collections › Teams”, edit the team, choose its commune, then open “Sector: neighbourhoods and avenues”. Tick whole neighbourhoods and/or avenues: the list comes from subscribers’ addresses, with their count. Nothing ticked: the whole commune.',
      'Each new subscriber is then assigned automatically to the team of their avenue, otherwise of their neighbourhood. For existing subscribers: team details › “See who to assign to this team”.',
    ],
  },
  {
    id: 'actualites',
    titre: 'How do I publish news?',
    mots: ['news', 'post', 'publish', 'announcement', 'feed', 'article'],
    reponse: [
      'In “News”, “New post”: title, text, photo and, if needed, the English version. Tick who sees it: public site, subscribers’ space, teams’ app.',
      'A draft appears nowhere; “Publish” puts it online, “Withdraw” hides it without deleting it.',
    ],
  },
  {
    id: 'commercial-terrain',
    titre: 'How do I add a sales agent to a field team?',
    mots: ['sales agent', 'sales', 'canvassing', 'field sign up', 'register in the field', 'prospecting'],
    reponse: [
      'In “Field team”, attach the sales agent to a team. In “Daily schedule”, choose them in the “Sales agent” column for the day’s team.',
      'On their phone, the field app gives them the “Sign up” tab: they register a new subscriber on site, with the entrance location. The account arrives in “Subscribers › To approve”; the record shows who registered it.',
    ],
  },
  {
    id: 'equipe-site',
    titre: 'How do I change the team shown on the site?',
    mots: ['site team', 'our team', 'leadership team', 'team photo', 'site members', 'show on site'],
    reponse: ['Management team: add a person (name, role in French and English, photo with their consent), reorder with the arrows, hide or show them. This is separate from the field staff.'],
    action: { libelle: 'Open the management team', cible: 'page:equipeSite' },
    pour: ['site.gerer'],
  },
  {
    id: 'personnel',
    titre: 'How do I add a driver or a collector?',
    mots: ['add person', 'staff', 'field team', 'driver', 'collector', 'agent', 'employee', 'new colleague', 'deactivate account', 'photo'],
    reponse: [
      'Field team › “+ Add a person”: photo, name, phone, role and usual team. The person then signs in with their phone (SMS code): the back office for office roles and supervisors, the field app for drivers and collectors.',
      'Someone who leaves is deactivated: they can no longer sign in, their history stays.',
    ],
    action: { libelle: 'Open the field team', cible: 'page:equipe' },
    pour: ['personnel.gerer'],
  },
  {
    id: 'vehicules',
    titre: 'How do I manage the vehicles?',
    mots: ['vehicle', 'vehicles', 'truck', 'tricycle', 'fleet', 'breakdown', 'insurance', 'roadworthiness', 'number plate', 'mileage'],
    reponse: [
      'Fleet and equipment › Vehicles: “+ Add a vehicle” (type, name, number plate, capacity, odometer, status, insurance and roadworthiness dates). An alert shows 30 days before the papers expire.',
      'A vehicle broken down or in maintenance cannot be assigned in the schedule. The odometer is updated by the drivers’ departures and returns.',
    ],
    action: { libelle: 'Open the fleet', cible: 'page:parc:vehicules' },
    pour: ['parc.gerer'],
  },
  {
    id: 'incidents',
    titre: 'Where do I see reported breakdowns?',
    mots: ['problem', 'reported issues', 'issue', 'incident', 'incidents', 'breakdown reported', 'accident', 'report'],
    reponse: [
      'Fleet and equipment › “Issues reported”: what the teams report from their phone (breakdown, accident, damaged equipment). Supervisors get an SMS for each report.',
      'Mark an issue resolved; if the vehicle had been set as broken down, you can put it back in service at the same time.',
    ],
    action: { libelle: 'See reported issues', cible: 'page:parc:incidents' },
    pour: ['parc.gerer'],
  },
  {
    id: 'entretien',
    titre: 'How do I track vehicle maintenance?',
    mots: ['maintenance', 'oil change', 'tyres', 'brakes', 'service', 'repair', 'due date', 'garage'],
    reponse: [
      'Fleet and equipment › Maintenance: “Coming up” lists what is due soon or overdue (maintenance, insurance, roadworthiness test).',
      '“Record maintenance”: vehicle, kind, odometer, cost (in the currency of your choice) and next due date — suggested by kind (oil change: +5,000 km or 3 months). The alert goes off at whichever comes first.',
    ],
    action: { libelle: 'Open maintenance', cible: 'page:parc:entretien' },
    pour: ['parc.gerer'],
  },
  {
    id: 'couts',
    titre: 'How much does each vehicle cost?',
    mots: ['cost', 'costs', 'fuel', 'refuel', 'litres', 'report', 'monthly report', 'excel', 'export', 'cost per km', 'spending'],
    reponse: [
      'Fleet and equipment › Fuel and costs: the monthly report gives, per vehicle, days out, kilometres, litres, fuel, maintenance, total and cost per kilometre, compared with the previous month. “Download (Excel)” exports it.',
      'Record each refuel with “Add a refuel”: the price per litre is worked out automatically.',
    ],
    action: { libelle: 'Open the costs', cible: 'page:parc:couts' },
    pour: ['parc.gerer'],
  },
  {
    id: 'equipements',
    titre: 'How do I hand equipment to someone?',
    mots: ['equipment', 'vest', 'gloves', 'boots', 'shovel', 'stock', 'hand out', 'issue equipment', 'ppe'],
    reponse: [
      'Fleet and equipment › Equipment: stock per kind of item. “Hand out equipment” assigns it to a named person; they confirm receipt in “My day” on their phone.',
      'A hand-out is closed as “Returned” (back in stock), “Lost” or “Damaged” (leaves the stock).',
    ],
    action: { libelle: 'Open the equipment', cible: 'page:parc:equipements' },
    pour: ['parc.gerer'],
  },
  {
    id: 'tarifs',
    titre: 'How do I change the rates?',
    mots: ['rate', 'rates', 'price', 'prices', 'pricing', 'rate table', 'change price', 'reference', 'monthly subscription', 'pickup price'],
    reponse: [
      'Settings › Rates (management only): add, edit, hide or reorder the lines of the table, each with its currency.',
      'In each plan, the “Reference” rate sets the price applied to app subscribers; the price of a pickup is debited in francs, at today’s rate. The site shows the table within a minute.',
    ],
    action: { libelle: 'Open the rates', cible: 'page:reglages' },
    pour: ['reglages.gerer'],
  },
  {
    id: 'devises',
    titre: 'How do I add a currency or change the rate?',
    mots: ['currency', 'currencies', 'exchange rate', 'dollar', 'usd', 'euro', 'franc', 'cdf', 'exchange', 'default currency'],
    reponse: [
      'Settings › Currencies (management): add a currency with its rate (how many francs one unit is worth), change the rate, choose the dashboard’s default currency.',
      'Every currency list on the platform (rates, payments, costs) comes from there. Amounts stay stored in francs.',
    ],
    action: { libelle: 'Open the settings', cible: 'page:reglages' },
    pour: ['reglages.gerer'],
  },
  {
    id: 'reglages',
    titre: 'What is in the settings?',
    mots: ['settings', 'parameters', 'configuration', 'channels', 'sms', 'whatsapp', 'site figures', 'pickups per week'],
    reponse: ['Settings (management): Rates, Subscription (pickups per week), Messages to subscribers (SMS, WhatsApp), Public site figures, Currencies and Roles. Each card saves on its own; the site reads these values without being republished.'],
    action: { libelle: 'Open the settings', cible: 'page:reglages' },
    pour: ['reglages.gerer'],
  },
  {
    id: 'compte',
    titre: 'How do I change my password?',
    mots: ['password', 'my account', 'sign in', 'log in', 'sign out', 'log out', 'sms code', 'forgot', 'language', 'english', 'french'],
    reponse: [
      'At the bottom of the menu, “My account”: create or change your password and your photo. You can always sign in with a code received by SMS; “Forgot password” sends a code to choose a new one.',
      'After five failed attempts, the number is locked for fifteen minutes. The FR / EN switch at the bottom of the menu changes the back office language.',
    ],
    action: { libelle: 'Open my account', cible: 'page:compte' },
  },
  {
    id: 'terrain',
    titre: 'How do the teams use their phone?',
    mots: ['field app', 'phone', 'field', 'my day', 'offline', 'no network'],
    reponse: [
      'The field app (address /terrain, can be added to the home screen) shows the team’s collection, “My day” (team, vehicle, departure and return, reporting a problem, equipment) and, for collections, payments.',
      'Without network, pickup results are kept on the phone and sent when the connection comes back.',
    ],
  },
];
