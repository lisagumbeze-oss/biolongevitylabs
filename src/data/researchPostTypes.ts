export interface BlogFaqItem {
  question: string;
  answer: string;
}

export interface BlogSourceItem {
  title: string;
  url: string;
}

export interface BlogInPostImage {
  url: string;
  alt: string;
  width: number;
  height: number;
  caption?: string;
}

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  author: string;
  date: string;
  category: string;
  imageUrl: string;
  answerCapsule?: string;
  dateModified?: string;
  metaTitle?: string;
  metaDescription?: string;
  readingTimeMinutes?: number;
  tags?: string[];
  faq?: BlogFaqItem[];
  sources?: BlogSourceItem[];
  targetPage?: string;
  aiAssisted?: boolean;
  featuredImageAlt?: string;
  inPostImages?: BlogInPostImage[];
}
