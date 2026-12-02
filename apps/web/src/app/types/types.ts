export interface LinkData {
  shortCode: string;
  originalUrl: string;
  shortUrl: string;
  analyticsUrl: string;
  userId: string;
  createdAt: string;
  expiresAt: string | null;
  hasPassword: boolean;
  clicks: number;
}

export interface CreateLinkResponse {
  success: boolean;
  data?: LinkData;
  error?: string;
}

// Legacy interface para compatibilidade
export interface LinkAnalytics {
  shortCode: string;
  totalClicks: number;
  uniqueClicks: number;
  lastClickAt?: string | null;
  createdAt: string | null;
  
  // Geographic breakdown
  countries: Record<string, number>;
  regions: Record<string, number>;
  cities: Record<string, number>;
  
  // Device breakdown
  devices: Record<string, number>; // mobile, tablet, desktop
  browsers: Record<string, number>;
  operatingSystems: Record<string, number>;
  
  // Traffic sources
  referrers: Record<string, number>;
  utmSources: Record<string, number>;
  utmMediums: Record<string, number>;
  utmCampaigns: Record<string, number>;
  
  // Time-based analytics
  clicksByHour: Record<string, number>; // 0-23
  clicksByDay: Record<string, number>; // 0-6 (Sunday-Saturday)
  clicksByDate: Record<string, number>; // YYYY-MM-DD
  clicksByMonth: Record<string, number>; // YYYY-MM
}

export interface LinkProtection {
  password?: string;
  expiresAt?: Date;
}

export interface PaginatedLinks {
  links: LinkData[];
  totalCount: number;
  hasMore: boolean;
}
