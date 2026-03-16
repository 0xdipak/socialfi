import { google } from "googleapis";
import { config } from "../config";

const oauth2 = new google.auth.OAuth2(
  config.google.clientId,
  config.google.clientSecret,
  config.google.redirectUri,
);

const SCOPES = [
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
  "https://www.googleapis.com/auth/yt-analytics-monetary.readonly",
  "openid",
  "email",
  "profile",
];

export interface ChannelInfo {
  channelId: string;
  channelName: string;
  thumbnailUrl: string;
  subscribers: number;
  videoCount: number;
  totalViews: number;
}

export interface MonthlyRevenue {
  month: string;
  revenue: number;
  views: number;
  minutesWatched: number;
  cpm: number;
}

export interface CreatorMetrics {
  channel: ChannelInfo;
  revenue: MonthlyRevenue[];
  avgMonthlyRevenue: number;
  growthRate: number;
  stability: number;       // 0-100
  isMonetized: boolean;
}

export class YouTubeService {
  /// Generate OAuth consent screen URL
  static authUrl(state: string): string {
    return oauth2.generateAuthUrl({
      access_type: "offline",
      scope: SCOPES,
      prompt: "consent",
      state,
    });
  }

  /// Exchange one-time code for tokens
  static async exchangeCode(code: string) {
    const { tokens } = await oauth2.getToken(code);
    return {
      accessToken:  tokens.access_token!,
      refreshToken: tokens.refresh_token!,
      expiry:       new Date(tokens.expiry_date!),
    };
  }

  /// Refresh expired access token
  static async refresh(refreshToken: string) {
    oauth2.setCredentials({ refresh_token: refreshToken });
    const { credentials } = await oauth2.refreshAccessToken();
    return {
      accessToken: credentials.access_token!,
      expiry: new Date(credentials.expiry_date!),
    };
  }

  /// Fetch channel info via YouTube Data API v3
  static async channelInfo(accessToken: string): Promise<ChannelInfo> {
    oauth2.setCredentials({ access_token: accessToken });
    const yt  = google.youtube({ version: "v3", auth: oauth2 });
    const res = await yt.channels.list({ part: ["snippet", "statistics"], mine: true });
    const ch  = res.data.items?.[0];
    if (!ch) throw new Error("No channel found");

    return {
      channelId:    ch.id!,
      channelName:  ch.snippet?.title || "",
      thumbnailUrl: ch.snippet?.thumbnails?.medium?.url || "",
      subscribers:  +(ch.statistics?.subscriberCount || 0),
      videoCount:   +(ch.statistics?.videoCount || 0),
      totalViews:   +(ch.statistics?.viewCount || 0),
    };
  }

  /// Fetch 12-month revenue via YouTube Analytics API
  static async monthlyRevenue(accessToken: string, months = 12): Promise<MonthlyRevenue[]> {
    oauth2.setCredentials({ access_token: accessToken });
    const ytA = google.youtubeAnalytics({ version: "v2", auth: oauth2 });

    const end   = new Date();
    const start = new Date();
    start.setMonth(start.getMonth() - months);

    const res = await ytA.reports.query({
      ids:        "channel==MINE",
      startDate:  start.toISOString().split("T")[0],
      endDate:    end.toISOString().split("T")[0],
      metrics:    "estimatedRevenue,views,estimatedMinutesWatched",
      dimensions: "month",
      sort:       "month",
    });

    return (res.data.rows || []).map((r: any) => ({
      month:          r[0],
      revenue:        +r[1] || 0,
      views:          +r[2] || 0,
      minutesWatched: +r[3] || 0,
      cpm:            +r[2] > 0 ? (+r[1] / +r[2]) * 1000 : 0,
    }));
  }

  /// All-in-one: channel + revenue + derived metrics
  static async fullMetrics(accessToken: string): Promise<CreatorMetrics> {
    const channel = await this.channelInfo(accessToken);
    const revenue = await this.monthlyRevenue(accessToken);

    const revs = revenue.map((r) => r.revenue);
    const avg  = revs.length ? revs.reduce((a, b) => a + b, 0) / revs.length : 0;

    // growth: last-3 avg vs first-3 avg
    const recent = revs.slice(-3);
    const older  = revs.slice(0, 3);
    const rAvg   = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : 0;
    const oAvg   = older.length  ? older.reduce((a, b) => a + b, 0) / older.length  : 1;
    const growth  = ((rAvg - oAvg) / oAvg) * 100;

    // stability: 1 - coefficient of variation
    const variance = revs.reduce((s, v) => s + (v - avg) ** 2, 0) / (revs.length || 1);
    const cv       = avg > 0 ? Math.sqrt(variance) / avg : 1;
    const stability = Math.max(0, Math.min(100, Math.round((1 - cv) * 100)));

    return { channel, revenue, avgMonthlyRevenue: avg, growthRate: growth, stability, isMonetized: avg > 0 };
  }
}
