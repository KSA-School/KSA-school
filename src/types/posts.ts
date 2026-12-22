import type { ClassOption } from './directory';

export interface PhotoPost {
  id: string;
  authorId: string;
  authorName: string;
  authorRoll: string;
  authorClass: ClassOption | '';
  caption: string;
  imageDataUrl: string;
  likedByUserIds: string[];
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface PhotoComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorRoll: string;
  authorClass: ClassOption | '';
  text: string;
  createdAt: number;
}

export interface VideoPost {
  id: string;
  authorId: string;
  authorName: string;
  authorRoll: string;
  authorClass: ClassOption | '';
  title: string;
  youtubeUrl: string;
  youtubeVideoId: string;
  isShort: boolean;
  likedByUserIds: string[];
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface VideoComment {
  id: string;
  videoId: string;
  authorId: string;
  authorName: string;
  authorRoll: string;
  authorClass: ClassOption | '';
  text: string;
  createdAt: number;
}
