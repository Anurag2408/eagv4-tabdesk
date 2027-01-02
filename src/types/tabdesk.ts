export type TabGroupColor = 'blue' | 'slate' | 'green' | 'amber' | 'purple' | 'cyan';

export interface BrowserTabItem {
  id: string;
  title: string;
  url: string;
  domain: string;
  groupName: string | null;
  lastActiveHoursAgo: number;
  estMemoryMb: number;
  suspended: boolean;
  pinned?: boolean;
}

export interface GroupingRule {
  id: string;
  project: string;
  color: TabGroupColor;
  keywords: string[];
}

export interface SavedSession {
  id: string;
  name: string;
  savedAt: string;
  tabs: Array<{
    title: string;
    url: string;
    domain: string;
    groupName: string | null;
  }>;
}

export interface InboxItem {
  id: string;
  title: string;
  url: string;
  domain: string;
  bucket: 'Today' | 'Tomorrow' | 'Later';
  project: string;
  done: boolean;
  addedAt: string;
}
