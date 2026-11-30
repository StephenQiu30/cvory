declare namespace API {
  
        type AuthTokensResponse =
          {
              /** Access Token */
                'access_token': string;
              /** Refresh Token */
                'refresh_token': string;
              /** Expires In Seconds */
                'expires_in_seconds': number;
                'user': AuthUserResponse;
          }
        
  
        type AuthUserResponse =
          {
              /** Id */
                'id': string;
              /** Email */
                'email': string;
          }
        
  
        type AvatarUploadResponse =
          {
              /** Key */
                'key': string;
              /** Url */
                'url': string;
              /** Content Type */
                'content_type': string;
              /** Size Bytes */
                'size_bytes': number;
          }
        
  
        type BasicsSection =
          {
              /** Visible Optional Fields */
                'visible_optional_fields'?: ("gender" | "age" | "github" | "wechat" | "degree" | "website" | "location" | "expected_salary" | "work_years")[] | null;
              /** Full Name */
                'full_name'?: string;
              /** Phone */
                'phone'?: string;
              /** Email */
                'email'?: string;
              /** Avatar Url */
                'avatar_url'?: string;
              /** Avatar Alignment */
                'avatar_alignment'?: "template" | "left" | "right" | "hidden";
              /** Gender */
                'gender'?: string;
              /** Age */
                'age'?: string;
              /** Location */
                'location'?: string;
              /** Wechat */
                'wechat'?: string;
              /** Github */
                'github'?: string;
              /** Website */
                'website'?: string;
              /** Degree */
                'degree'?: string;
              /** Work Years */
                'work_years'?: string;
              /** Expected Salary */
                'expected_salary'?: string;
              /** Job Status */
                'job_status'?: string;
              /** Target Role */
                'target_role'?: string;
              /** Expected City */
                'expected_city'?: string;
              /** Custom Fields */
                'custom_fields'?: CustomFieldItem[];
          }
        
  
        type BodyImportResumeContentApiResumesImportPost =
          {
              /** File Word、TXT、Markdown 或 PDF，最大 5 MiB */
                'file': string;
          }


        type BodyUploadAvatarApiUploadsAvatarPost =
          {
              /** File PNG / JPEG / WebP 头像文件，最大 5MB */
                'file': string;
          }
        
  
        type ClaimResumeRequest =
          {
              /** Client Draft Id */
                'client_draft_id': string;
              /** Title */
                'title': string;
              /** Template Id */
                'template_id': "classic-single" | "compact-single" | "chinese-letter";
              /** Contract Version */
                'contract_version': number;
                'content': ResumeContent;
          }
        
  
        type ClaimResumeResponse =
          {
                'resume': ResumeDetailResponse;
              /** Already Claimed */
                'already_claimed': boolean;
          }
        
  
        type CreateResumeRequest =
          {
              /** Title */
                'title': string;
              /** Template Id */
                'template_id': "classic-single" | "compact-single" | "chinese-letter";
              /** Contract Version */
                'contract_version': number;
                'content'?: ResumeContent;
          }
        
  
        type CustomFieldItem =
          {
              /** Id */
                'id': string;
              /** Label */
                'label': string;
              /** Value */
                'value'?: string;
              /** Visible */
                'visible'?: boolean;
          }
        
  
        type deleteResumeApiResumesResumeIdDeleteParams =
          {
                'resume_id': string;
          }
        
  
        type DeleteResumeResponse =
          {
              /** Id */
                'id': string;
              /** Deleted At */
                'deleted_at': string;
          }
        
  
        type duplicateResumeApiResumesResumeIdDuplicatePostParams =
          {
                'resume_id': string;
          }
        
  
        type DuplicateResumeRequest =
          {
              /** Title */
                'title'?: string | null;
          }
        
  
        type exportResumeJsonApiResumesResumeIdExportJsonGetParams =
          {
                'resume_id': string;
          }
        
  
        type exportSavedResumeDocxApiResumesResumeIdExportDocxPostParams =
          {
                'resume_id': string;
          }


        type exportSavedResumePdfApiResumesResumeIdExportPdfPostParams =
          {
                'resume_id': string;
          }
        
  
        type exportSavedResumePngApiResumesResumeIdExportPngPostParams =
          {
                'resume_id': string;
          }


        type ExportSnapshotPdfRequest =
          {
              /** Title */
                'title': string;
              /** Template Id */
                'template_id': "classic-single" | "compact-single" | "chinese-letter";
              /** Contract Version */
                'contract_version': number;
                'content': ResumeContent;
          }
        
  
        type getResumeDetailApiResumesResumeIdGetParams =
          {
                'resume_id': string;
          }
        
  
        type getSharedResumeApiShareShareTokenGetParams =
          {
                'share_token': string;
          }
        
  
        type HealthResponse =
          {
              /** Status */
                'status': string;
              /** Contract Version */
                'contract_version'?: number;
          }
        
  
        type HTTPValidationError =
          {
              /** Detail */
                'detail'?: ValidationError[];
          }
        
  
        type LogoutRequest =
          {
              /** Refresh Token */
                'refresh_token'?: string | null;
          }
        
  
        type LogoutResponse =
          {
              /** Logged Out */
                'logged_out': boolean;
          }
        
  
        type PublicSharedResumeResponse =
          {
              /** Title */
                'title': string;
              /** Template Id */
                'template_id': "classic-single" | "compact-single" | "chinese-letter";
              /** Contract Version */
                'contract_version': number;
                'content': ResumeContent;
              /** Updated At */
                'updated_at': string;
          }
        
  
        type ReadinessResponse =
          {
              /** Status */
                'status': "ready" | "degraded";
              /** Postgres */
                'postgres': "up" | "down";
              /** Redis */
                'redis': "up" | "down";
          }
        
  
        type RefreshTokenRequest =
          {
              /** Refresh Token */
                'refresh_token': string;
          }
        
  
        type ResumeContent =
          {
                'basics'?: BasicsSection;
                'style_overrides'?: StyleOverrides;
              /** Sections */
                'sections'?: ResumeSection[];
          }
        
  
        type ResumeDetailResponse =
          {
              /** Id */
                'id': string;
              /** Title */
                'title': string;
              /** Template Id */
                'template_id': "classic-single" | "compact-single" | "chinese-letter";
              /** Contract Version */
                'contract_version': number;
              /** Version */
                'version': number;
              /** Share Enabled */
                'share_enabled': boolean;
              /** Share Token */
                'share_token'?: string | null;
              /** Created At */
                'created_at': string;
              /** Updated At */
                'updated_at': string;
                'content': ResumeContent;
          }
        
  
        type ResumeImportResponse =
          {
              /** Format */
                'format': "doc" | "docx" | "pdf" | "txt" | "md";
              /** Text */
                'text': string;
          }


        type ResumeJsonExportPayload =
          {
              /** Contract Version */
                'contract_version': number;
              /** Title */
                'title': string;
              /** Template Id */
                'template_id': "classic-single" | "compact-single" | "chinese-letter";
                'content': ResumeContent;
          }
        
  
        type ResumeListItem =
          {
              /** Id */
                'id': string;
              /** Title */
                'title': string;
              /** Template Id */
                'template_id': "classic-single" | "compact-single" | "chinese-letter";
              /** Contract Version */
                'contract_version': number;
              /** Version */
                'version': number;
              /** Share Enabled */
                'share_enabled': boolean;
              /** Share Token */
                'share_token'?: string | null;
              /** Created At */
                'created_at': string;
              /** Updated At */
                'updated_at': string;
              /** Avatar Url */
                'avatar_url'?: string;
          }


        type ResumeListResponse =
          {
              /** Items */
                'items': ResumeListItem[];
          }
        
  
        type ResumeSection =
          {
              /** Id */
                'id': string;
              /** Type */
                'type': "education" | "work" | "projects" | "skills" | "campus" | "awards" | "other" | "research" | "portfolio" | "summary" | "custom";
              /** Title */
                'title': string;
              /** Visible */
                'visible'?: boolean;
              /** Items */
                'items'?: ResumeSectionItem[];
              /** Rich Text Html */
                'rich_text_html'?: string;
          }
        
  
        type ResumeSectionItem =
          {
              /** Id */
                'id': string;
              /** Title */
                'title'?: string;
              /** Subtitle */
                'subtitle'?: string;
              /** Start Month */
                'start_month'?: string;
              /** End Month */
                'end_month'?: string;
              /** Is Current */
                'is_current'?: boolean;
              /** Location */
                'location'?: string;
              /** Link */
                'link'?: string;
              /** Content Html */
                'content_html'?: string;
          }
        
  
        type saveResumeApiResumesResumeIdPutParams =
          {
                'resume_id': string;
          }
        
  
        type SaveResumeRequest =
          {
              /** Title */
                'title': string;
              /** Template Id */
                'template_id': "classic-single" | "compact-single" | "chinese-letter";
              /** Contract Version */
                'contract_version': number;
              /** Expected Version */
                'expected_version': number;
                'content': ResumeContent;
          }
        
  
        type SendOtpRequest =
          {
              /** Email */
                'email': string;
          }
        
  
        type SendOtpResponse =
          {
              /** Sent */
                'sent': boolean;
              /** Expires In Seconds */
                'expires_in_seconds': number;
              /** Retry After Seconds */
                'retry_after_seconds': number;
          }
        
  
        type StyleOverrides =
          {
              /** Font Family */
                'font_family'?: "sans" | "serif" | null;
              /** Font Size Pt */
                'font_size_pt'?: 9 | 10 | 11 | 12 | null;
              /** Line Height */
                'line_height'?: number | null;
              /** Spacing */
                'spacing'?: "compact" | "standard" | "relaxed" | null;
              /** Accent Color */
                'accent_color'?: string | null;
          }
        
  
        type toggleShareApiResumesResumeIdSharePatchParams =
          {
                'resume_id': string;
          }
        
  
        type ToggleShareRequest =
          {
              /** Enabled */
                'enabled': boolean;
          }
        
  
        type ToggleShareResponse =
          {
              /** Id */
                'id': string;
              /** Share Enabled */
                'share_enabled': boolean;
              /** Share Token */
                'share_token'?: string | null;
          }
        
  
        type ValidationError =
          {
              /** Location */
                'loc': (string | number)[];
              /** Message */
                'msg': string;
              /** Error Type */
                'type': string;
              /** Input */
                'input'?: any;
              /** Context */
                'ctx'?: Record<string, any>;
          }
        
  
        type VerifyOtpRequest =
          {
              /** Email */
                'email': string;
              /** Code */
                'code': string;
          }
        
  
}
