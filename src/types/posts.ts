import type { ClassOption, UserProfileSlotId } from './directory';

export interface PhotoPost {
  id: string;
  authorId: UserProfileSlotId;
  authorName: string;
  authorRoll: string;
  authorClass: ClassOption | '';
  caption: string;
  imageDataUrl: string;
  likedByUserIds: UserProfileSlotId[];
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface PhotoComment {
  id: string;
  postId: string;
  authorId: UserProfileSlotId;
  authorName: string;
  authorRoll: string;
  authorClass: ClassOption | '';
  text: string;
  createdAt: number;
}

export interface VideoPost {
  id: string;
  authorId: UserProfileSlotId;
  authorName: string;
  authorRoll: string;
  authorClass: ClassOption | '';
  title: string;
  youtubeUrl: string;
  youtubeVideoId: string;
  isShort: boolean;
  likedByUserIds: UserProfileSlotId[];
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface VideoComment {
  id: string;
  videoId: string;
  authorId: UserProfileSlotId;
  authorName: string;
  authorRoll: string;
  authorClass: ClassOption | '';
  text: string;
  createdAt: number;
}
