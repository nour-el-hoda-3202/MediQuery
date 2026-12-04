/** Libellés français des catégories (qtype) MedQuAD. */
export const CATEGORY_LABELS: Record<string, string> = {
  information: "Informations générales",
  symptoms: "Symptômes",
  treatment: "Traitement",
  inheritance: "Hérédité",
  frequency: "Fréquence",
  "genetic changes": "Changements génétiques",
  causes: "Causes",
  "exams and tests": "Examens et tests",
  research: "Recherche",
  outlook: "Pronostic",
  susceptibility: "Personnes à risque",
  considerations: "Considérations",
  prevention: "Prévention",
  stages: "Stades",
  complications: "Complications",
  "support groups": "Groupes de soutien",
};

export const categoryLabel = (id: string) => CATEGORY_LABELS[id] ?? id;

export const SUGGESTIONS = [
  "Quels sont les symptômes du diabète de type 2 ?",
  "Comment traiter l'hypertension artérielle ?",
  "What causes Alzheimer's disease?",
  "Le glaucome est-il héréditaire ?",
];
