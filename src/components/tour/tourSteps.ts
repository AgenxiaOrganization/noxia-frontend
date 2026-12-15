/**
 * Étapes de la visite guidée du tableau de bord.
 *
 * `target` désigne l'élément à mettre en lumière :
 *  - un sélecteur CSS (de préférence un attribut `data-tour` posé dans le code) ;
 *  - ou `{ text }` : le premier bouton visible dont le libellé contient ce texte.
 * Sans cible (ou si elle est absente, par exemple module verrouillé ou écran
 * mobile), la bulle s'affiche au centre de l'écran avec le même texte.
 */
export type TourTarget = string | { text: string; exact?: boolean }

export interface TourStep {
  section: string
  route?: string
  target?: TourTarget
  title: string
  body: string
}

export const TOUR_STEPS: TourStep[] = [
  {
    section: 'Bienvenue',
    title: 'Bonjour, je suis Nox !',
    body: "Je vais vous faire découvrir NOXIA, écran par écran, en quelques minutes. Utilisez « Suivant » pour avancer, « Précédent » pour revenir en arrière, ou les flèches du clavier. Vous pouvez arrêter à tout moment.",
  },

  // ── Interface ────────────────────────────────────────────────────────────
  {
    section: 'Interface', route: '/dashboard', target: '[data-tour="sidebar"]',
    title: 'Le menu principal',
    body: "Tous les modules sont ici : produits, stock, caisse, équipe, finances, messagerie… Le bouton « Réduire le menu », tout en bas, replie ce menu pour gagner de la place.",
  },
  {
    section: 'Interface', route: '/dashboard', target: '[data-tour="themes"]',
    title: 'Vos couleurs',
    body: "« Police » change la couleur d'accent, « Fond » le thème (sombre, noir, bleu nuit, clair). Votre choix est mémorisé sur cet appareil.",
  },
  {
    section: 'Interface', route: '/dashboard', target: '[data-tour="company-id"]',
    title: "L'ID de votre établissement",
    body: "Il est masqué par défaut : l'œil l'affiche, l'icône voisine le copie. Il sert à activer le bot WhatsApp ou Telegram.",
  },
  {
    section: 'Interface', route: '/dashboard', target: '[data-tour="notifications"]',
    title: 'Messages et notifications',
    body: "La bulle regroupe les échanges avec le bot, la cloche vous prévient d'une nouvelle commande, d'une vente ou d'une alerte de stock. La pastille compte les éléments non lus.",
  },
  {
    section: 'Interface', route: '/dashboard', target: '[data-tour="profile"]',
    title: 'Votre profil',
    body: "Votre plan, votre ID employé (votre clé de connexion, à ne jamais partager), les paramètres et la déconnexion. C'est aussi ici que vous pourrez relancer cette visite : « Visite guidée ».",
  },

  // ── Tableau de bord ──────────────────────────────────────────────────────
  {
    section: 'Tableau de bord', route: '/dashboard', target: '[data-tour="dash-period"]',
    title: 'La période analysée',
    body: 'Basculez entre Jour, Semaine, Mois et Année : tous les chiffres de la page suivent ce choix.',
  },
  {
    section: 'Tableau de bord', route: '/dashboard', target: '[data-tour="dash-kpis"]',
    title: "L'essentiel en un coup d'œil",
    body: "Chiffre d'affaires, nombre de ventes, articles en alerte et employés actifs. Cliquez sur une carte pour voir le détail.",
  },
  {
    section: 'Tableau de bord', route: '/dashboard', target: '[data-tour="dash-chart"]',
    title: 'Vos ventes dans le temps',
    body: "Repérez vos heures et vos jours d'affluence pour organiser l'équipe et les commandes.",
  },
  {
    section: 'Tableau de bord', route: '/dashboard', target: '[data-tour="dash-transactions"]',
    title: 'Les dernières transactions',
    body: 'Chaque vente apparaît ici en direct : caissier, articles, montant et moyen de paiement.',
  },
  {
    section: 'Tableau de bord', route: '/dashboard', target: '[data-tour="dash-alerts"]',
    title: 'Alertes de stock et top produit',
    body: 'Les articles sous leur seuil ou en rupture, et votre meilleure vente de la période.',
  },

  // ── Configuration ────────────────────────────────────────────────────────
  {
    section: 'Configuration', route: '/settings', target: '[data-tour="settings-tabs"]',
    title: 'Première chose à faire : vos paramètres',
    body: "« Mon profil » pour vos informations, « Général » pour le nom, le logo, l'adresse et surtout le fuseau horaire de l'établissement, « Documents » pour faire certifier votre établissement. N'oubliez pas « Enregistrer ».",
  },

  // ── Catalogue ────────────────────────────────────────────────────────────
  {
    section: 'Catalogue', route: '/products', target: { text: 'Catégories' },
    title: "D'abord, les catégories",
    body: "Boissons et Nourriture sont déjà créées, avec leurs sous-catégories (Bière, Jus, Accompagnement, Dessert…) : renommez-les, supprimez-les ou ajoutez les vôtres. Le type choisi (Boisson, Nourriture ou Service) adapte le formulaire des articles.",
  },
  {
    section: 'Catalogue', route: '/products', target: { text: 'Ajouter un produit' },
    title: 'Ajouter vos articles',
    body: "Une boisson se vend à l'unité ou au casier. Pour la cuisine, créez d'abord vos éléments (poulet, alloco, frites, sauce…), puis vos plats composés : ce qui est toujours dans le plat, et les choix du client avec leurs suppléments.",
  },
  {
    section: 'Catalogue', route: '/products', target: { text: 'Menu par QR code' },
    title: 'Votre menu par QR code',
    body: 'Activez-le pour imprimer un QR code : vos clients consultent la carte sur leur téléphone et peuvent passer une précommande.',
  },
  {
    section: 'Catalogue', route: '/products', target: '[data-tour="products-grid"]',
    title: 'Vos articles',
    body: "Chaque carte affiche le prix, le stock et son état (OK, stock faible, rupture). Les boutons Modifier, Formules (ex. 3 bières à prix fixe) et Supprimer sont en bas de chaque carte.",
  },

  // ── Stock ────────────────────────────────────────────────────────────────
  {
    section: 'Stock', route: '/stock', target: '[data-tour="stock-table"]',
    title: 'Le stock, article par article',
    body: "Les ventes décomptent le stock automatiquement. Utilisez + pour une livraison et − pour une perte ou une correction. Un plat composé n'a pas de stock propre : ce sont ses éléments qui sont décomptés.",
  },
  {
    section: 'Stock', route: '/stock', target: { text: 'Rapport des pertes' },
    title: 'Le rapport des pertes',
    body: 'Casses, péremptions et autres pertes déclarées, par période et par article.',
  },

  // ── Caisse ───────────────────────────────────────────────────────────────
  {
    section: 'Caisse', route: '/pos', target: '[data-tour="pos-products"]',
    title: 'La caisse',
    body: "Cherchez ou filtrez, puis touchez un article pour l'ajouter. Un plat composé ouvre le choix de l'accompagnement ; un article avec formule propose la vente à l'unité ou en lot.",
  },
  {
    section: 'Caisse', route: '/pos', target: '[data-tour="pos-cart"]',
    title: 'Le panier et l\'encaissement',
    body: "Ajustez les quantités, puis « Encaisser » : choisissez Espèces, Mobile Money, Carte ou Autre. Le reçu peut être imprimé immédiatement. Sans internet, utilisez NOXIA Caisse pour Windows (Finances › Trésorerie & Caisses).",
  },
  {
    section: 'Caisse', route: '/pos', target: '[data-tour="pos-daily"]',
    title: 'Les encaissements du jour',
    body: 'Le total encaissé et la répartition par moyen de paiement, mis à jour en temps réel.',
  },
  {
    section: 'Caisse', route: '/preorders', target: 'main h1',
    title: "La file d'attente",
    body: 'Les commandes passées par vos clients depuis le menu QR arrivent ici. « Encaisser » les transforme en vente ; sans action, elles expirent automatiquement.',
  },

  // ── Équipe ───────────────────────────────────────────────────────────────
  {
    section: 'Équipe', route: '/employees', target: { text: 'Ajouter', exact: true },
    title: 'Ajouter un employé',
    body: "Nom, rôle, e-mail, salaire… NOXIA génère son ID employé : l'employé se connecte avec son e-mail et cet ID. Envoyez-le-lui par e-mail ou WhatsApp depuis la liste.",
  },
  {
    section: 'Équipe', route: '/employees', target: { text: 'Permissions', exact: true },
    title: 'Les permissions par rôle',
    body: 'Choisissez ce que chaque rôle peut voir et faire : ventes, stock, rapports, paramètres, employés. Elles s\'appliquent aussi au bot WhatsApp et Telegram.',
  },
  {
    section: 'Équipe', route: '/employees', target: '[data-tour="employees-table"]',
    title: 'Votre équipe',
    body: "Pour chaque employé : son ID (afficher, copier, régler l'expiration), son salaire et ses ventes. Les actions permettent d'envoyer ses identifiants, de régénérer son ID ou de le désactiver.",
  },
  {
    section: 'Équipe', route: '/fournisseurs', target: { text: 'Ajouter un distributeur' },
    title: 'Vos fournisseurs',
    body: 'Enregistrez vos distributeurs et les produits qu\'ils vous livrent, pour les retrouver et les contacter en un clic.',
  },

  // ── Gestion ──────────────────────────────────────────────────────────────
  {
    section: 'Gestion', route: '/finance', target: '[data-tour="finance-tabs"]',
    title: 'Finances et comptabilité',
    body: 'Charges et bilan du mois, caisses enregistreuses et caisse Windows hors ligne (Trésorerie), fiches de paie, TVA et cachet numérique. Tout s\'exporte en Excel.',
  },
  {
    section: 'Gestion', route: '/reports', target: { text: 'Imprimer / PDF' },
    title: 'Les rapports',
    body: "Chiffre d'affaires, panier moyen, top produits, performance des employés… sur la période de votre choix, à imprimer ou à exporter en PDF, Excel ou Word.",
  },
  {
    section: 'Gestion', route: '/alerts', target: 'main h1',
    title: 'Les alertes de stock',
    body: "Les articles en stock faible ou en rupture, les canaux d'alerte (WhatsApp, e-mail, push) et les seuils de chaque produit.",
  },
  {
    section: 'Gestion', route: '/notifications', target: 'main h1',
    title: 'L\'historique des notifications',
    body: 'Toutes les notifications de l\'établissement, à filtrer et à marquer comme lues.',
  },

  // ── Connecté ─────────────────────────────────────────────────────────────
  {
    section: 'Connecté', route: '/messaging', target: { text: 'Activation', exact: true },
    title: 'Le bot WhatsApp et Telegram',
    body: "Dans « Activation », envoyez au bot l'ID de l'établissement puis votre ID employé : vous pilotez ensuite NOXIA depuis votre téléphone. Chaque employé active sa propre session, avec ses propres droits.",
  },
  {
    section: 'Connecté', route: '/certification', target: 'main h1',
    title: 'La certification NOXIA',
    body: 'Soumettez vos documents (RCCM, NIF…) dans Paramètres › Documents pour obtenir le badge « certifié ».',
  },
  {
    section: 'Connecté', route: '/subscription', target: 'main h1',
    title: 'Votre abonnement',
    body: 'Votre plan actuel, la date du prochain paiement et les autres plans. Le paiement se fait par Mobile Money ou par carte.',
  },
  {
    section: 'Connecté', route: '/logs', target: 'main h1',
    title: 'Le journal des logs',
    body: 'Qui a fait quoi, et quand : chaque action de l\'équipe est tracée. Pratique en cas d\'écart de caisse ou de stock.',
  },
  {
    section: 'Connecté', route: '/dashboard', target: '.chat-window-toggle',
    title: "L'assistant IA",
    body: "Ce bouton, présent sur toutes les pages, ouvre l'assistant : posez vos questions en français (« Quel est mon chiffre du jour ? », « Qu'est-ce qui est en rupture ? »).",
  },

  {
    section: 'Terminé',
    title: 'Vous êtes prêt !',
    body: "Commencez par vos paramètres, vos catégories et vos articles, puis encaissez votre première vente. Vous pourrez relancer cette visite à tout moment depuis votre menu profil, et le guide PDF complet est téléchargeable ci-dessous.",
  },
]
