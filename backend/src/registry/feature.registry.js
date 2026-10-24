const featureRegistry = [
  // ---------------------------------------GeoTrack-----------------------------------------------------
  {
    productId: "69589d3ba7306459dd47fd87",
    productName: "GeoTrack",
    features: [

      // =====================
      // TRIAL & CORE LIMITS
      // =====================
      {
        featureSlug: "trial-duration",
        displayName: "Trial Duration",
        featureType: "limit",
        unit: "days",
        description: "Trial validity period",
        uiTemplate: "Trial for {value} days",
      },
      {
        featureSlug: "user-limit",
        displayName: "Maximum Users",
        featureType: "limit",
        unit: "users",
        description: "Maximum number of users allowed",
        uiTemplate: "Includes {value} users",
      },
      {
        featureSlug: "storage-per-user",
        displayName: "Storage per User",
        featureType: "limit",
        unit: "MB",
        description: "Storage allocated per user",
        uiTemplate: "{value} MB per user",
      },
      {
        featureSlug: "api-calls-per-user",
        displayName: "API Calls / User / Month",
        featureType: "limit",
        unit: "calls",
        description: "Monthly API call limit per user",
        uiTemplate: "{value} API calls per user",
      },
      {
        featureSlug: "client-record-limit",
        displayName: "Client Records",
        featureType: "limit",
        unit: "records",
        description: "Maximum number of client records",
        uiTemplate: "Up to {value} clients",
      },

      // =====================
      // GPS & LOCATION
      // =====================
      {
        featureSlug: "real-time-gps",
        displayName: "Real-Time GPS Tracking",
        featureType: "boolean",
        description: "Live GPS tracking of field staff",
        uiTemplate: "Real-time GPS tracking",
      },
      {
        featureSlug: "location-history-days",
        displayName: "Location History",
        featureType: "limit",
        unit: "days",
        description: "Location history retention",
        uiTemplate: "{value} days location history",
      },
      {
        featureSlug: "geofencing",
        displayName: "Geofencing",
        featureType: "boolean",
        description: "Geofence creation and alerts",
        uiTemplate: "Geofencing support",
      },

      // =====================
      // CLIENT & CRM
      // =====================
      {
        featureSlug: "client-creation",
        displayName: "Client Creation",
        featureType: "boolean",
        description: "Create and manage clients",
        uiTemplate: "Client creation",
      },
      {
        featureSlug: "client-import",
        displayName: "Client Import",
        featureType: "limit",
        unit: "records",
        description: "Bulk client import limit",
        uiTemplate: "Import up to {value} clients",
      },
      {
        featureSlug: "client-status",
        displayName: "Client Status Tracking",
        featureType: "boolean",
        description: "Track client status",
        uiTemplate: "Client status tracking",
      },
      {
        featureSlug: "basic-crm",
        displayName: "Basic CRM",
        featureType: "boolean",
        description: "Basic CRM features",
        uiTemplate: "Basic CRM",
      },
      {
        featureSlug: "advanced-crm",
        displayName: "Advanced CRM",
        featureType: "boolean",
        description: "Advanced CRM capabilities",
        uiTemplate: "Advanced CRM",
      },

      // =====================
      // ATTENDANCE & EXPENSES
      // =====================
      {
        featureSlug: "meeting-logging",
        displayName: "Meeting Logging",
        featureType: "boolean",
        description: "Log client meetings",
        uiTemplate: "Meeting logging",
      },
      {
        featureSlug: "expense-logging",
        displayName: "Expense Logging",
        featureType: "boolean",
        description: "Log work-related expenses",
        uiTemplate: "Expense logging",
      },
      {
        featureSlug: "receipt-attachments",
        displayName: "Receipt Attachments",
        featureType: "boolean",
        description: "Attach receipts to expenses",
        uiTemplate: "Receipt attachments",
      },

      // =====================
      // SEARCH, FILTERS & MAPS
      // =====================
      {
        featureSlug: "pincode-filter",
        displayName: "Pincode Filtering",
        featureType: "boolean",
        description: "Filter users by pincode",
        uiTemplate: "Pincode-based filtering",
      },
      {
        featureSlug: "advanced-search",
        displayName: "Advanced Search",
        featureType: "boolean",
        description: "Advanced data search",
        uiTemplate: "Advanced search",
      },
      {
        featureSlug: "interactive-maps",
        displayName: "Interactive Maps",
        featureType: "boolean",
        description: "Map-based tracking views",
        uiTemplate: "Interactive maps",
      },

      // =====================
      // REPORTING & ANALYTICS
      // =====================
      {
        featureSlug: "basic-dashboard",
        displayName: "Basic Dashboard",
        featureType: "boolean",
        description: "Basic operational dashboard",
        uiTemplate: "Basic dashboard",
      },
      {
        featureSlug: "advanced-analytics",
        displayName: "Advanced Analytics",
        featureType: "boolean",
        description: "Advanced analytics & insights",
        uiTemplate: "Advanced analytics",
      },
      {
        featureSlug: "custom-reports",
        displayName: "Custom Reports",
        featureType: "boolean",
        description: "Custom report generation",
        uiTemplate: "Custom reports",
      },
      {
        featureSlug: "data-export",
        displayName: "Data Export",
        featureType: "boolean",
        description: "Export data to CSV/Excel",
        uiTemplate: "Data export",
      },

      // =====================
      // NOTIFICATIONS & WORKFLOWS
      // =====================
      {
        featureSlug: "activity-notifications",
        displayName: "Activity Notifications",
        featureType: "boolean",
        description: "User activity notifications",
        uiTemplate: "Activity notifications",
      },
      {
        featureSlug: "automated-workflows",
        displayName: "Automated Workflows",
        featureType: "boolean",
        description: "Workflow automation",
        uiTemplate: "Automated workflows",
      },

      // =====================
      // INTEGRATIONS & API
      // =====================
      {
        featureSlug: "api-access",
        displayName: "API Access",
        featureType: "boolean",
        description: "Developer API access",
        uiTemplate: "API access",
      },
      {
        featureSlug: "erp-integration",
        displayName: "ERP Integration",
        featureType: "boolean",
        description: "ERP system integration",
        uiTemplate: "ERP integration",
      },
      {
        featureSlug: "custom-integrations",
        displayName: "Custom Integrations",
        featureType: "boolean",
        description: "Custom third-party integrations",
        uiTemplate: "Custom integrations",
      },

      // =====================
      // SECURITY & ACCESS
      // =====================
      {
        featureSlug: "role-based-access",
        displayName: "Role-Based Access Control",
        featureType: "boolean",
        description: "Role-based permissions",
        uiTemplate: "RBAC support",
      },
      {
        featureSlug: "audit-logs",
        displayName: "Audit Logs",
        featureType: "limit",
        unit: "days",
        description: "Audit log retention",
        uiTemplate: "{value} days audit logs",
      },

      // =====================
      // ENTERPRISE
      // =====================
      {
        featureSlug: "white-label",
        displayName: "White Labeling",
        featureType: "boolean",
        description: "Remove GeoTrack branding",
        uiTemplate: "White-label option",
      },
      {
        featureSlug: "dedicated-infrastructure",
        displayName: "Dedicated Infrastructure",
        featureType: "boolean",
        description: "Dedicated infrastructure deployment",
        uiTemplate: "Dedicated infrastructure",
      },
      {
        featureSlug: "dedicated-account-manager",
        displayName: "Dedicated Account Manager",
        featureType: "boolean",
        description: "Assigned account manager",
        uiTemplate: "Dedicated account manager",
      },
      {
        featureSlug: "on-premise-deployment",
        displayName: "On-Premise Deployment",
        featureType: "boolean",
        description: "On-premise installation option",
        uiTemplate: "On-premise deployment",
      },
      {
        featureSlug: "support-24-7",
        displayName: "24/7 Support",
        featureType: "boolean",
        description: "24/7 dedicated support",
        uiTemplate: "24/7 support",
      },
    ],
  },

  // -------------------------------------Workeye---------------------------------------------
  {
    productId: "69589e3fe70228ef3c25f26c",
    productName: "WorkEye",
    features: [

      // ---------------- Core Limits ----------------
      {
        featureSlug: "user-limit",
        displayName: "Users",
        featureType: "limit",
        unit: "users",
        description: "Maximum number of employees that can be monitored",
        uiTemplate: "Includes {value} users",
      },
      {
        featureSlug: "storage-limit",
        displayName: "Storage",
        featureType: "limit",
        unit: "GB",
        description: "Cloud storage available for screenshots and tracking logs",
        uiTemplate: "Up to {value} GB storage",
      },

      // ---------------- Attendance ----------------
      {
        featureSlug: "punch-in-out",
        displayName: "Punch In / Punch Out",
        featureType: "boolean",
        description: "One-click work session start and end tracking",
        uiTemplate: "Punch in / punch out attendance",
      },
      {
        featureSlug: "attendance-logging",
        displayName: "Attendance Logging",
        featureType: "boolean",
        description: "Stores punch-in and punch-out timestamps",
        uiTemplate: "Attendance time logging",
      },
      {
        featureSlug: "daily-attendance",
        displayName: "Daily Attendance Tracking",
        featureType: "boolean",
        description: "Tracks daily attendance records per employee",
        uiTemplate: "Daily attendance tracking",
      },
      {
        featureSlug: "attendance-analytics",
        displayName: "Attendance Analytics",
        featureType: "boolean",
        description: "Detailed attendance page with analytics and insights",
        uiTemplate: "Attendance analytics",
      },
      {
        featureSlug: "session-history",
        displayName: "Session History",
        featureType: "boolean",
        description: "Work session history and total work duration tracking",
        uiTemplate: "Session history & work duration",
      },

      // ---------------- Activity Monitoring ----------------
      {
        featureSlug: "activity-monitoring",
        displayName: "Activity Monitoring",
        featureType: "boolean",
        description: "Keyboard and mouse usage tracking for productivity",
        uiTemplate: "Keyboard & mouse activity tracking",
      },
      {
        featureSlug: "idle-detection",
        displayName: "Idle Detection",
        featureType: "boolean",
        description: "Detects inactivity after configurable idle threshold",
        uiTemplate: "Smart idle detection",
      },
      {
        featureSlug: "status-management",
        displayName: "Active / Idle / Offline Status",
        featureType: "boolean",
        description: "Maintains real-time working status of employees",
        uiTemplate: "Real-time status tracking",
      },
      {
        featureSlug: "last-activity",
        displayName: "Last Activity Tracking",
        featureType: "boolean",
        description: "Tracks last active timestamp for each employee",
        uiTemplate: "Last activity tracking",
      },

      // ---------------- Screenshot Monitoring ----------------
      {
        featureSlug: "screenshot-capture",
        displayName: "Screenshot Capture",
        featureType: "boolean",
        description: "Periodic screenshot capture while employee is punched in",
        uiTemplate: "Automated screenshots",
      },
      {
        featureSlug: "screenshot-stop-on-punchout",
        displayName: "Screenshot Stop on Punch Out",
        featureType: "boolean",
        description: "Stops screenshot capture immediately after punch-out",
        uiTemplate: "Screenshots stop after punch-out",
      },
      {
        featureSlug: "screenshot-interval-config",
        displayName: "Configurable Screenshot Interval",
        featureType: "boolean",
        description: "Admin configurable screenshot capture interval",
        uiTemplate: "Custom screenshot interval",
      },

      // ---------------- Real-time & Sync ----------------
      {
        featureSlug: "real-time-dashboard",
        displayName: "Live Dashboard",
        featureType: "boolean",
        description: "Real-time dashboard showing all members' working status",
        uiTemplate: "Live monitoring dashboard",
      },
      {
        featureSlug: "member-counts",
        displayName: "Active Member Counts",
        featureType: "boolean",
        description: "Displays active, idle and offline employee counts",
        uiTemplate: "Active / Idle / Offline counts",
      },
      {
        featureSlug: "real-time-updates",
        displayName: "Real-time Status Updates",
        featureType: "boolean",
        description: "Real-time updates across dashboard, teams and attendance",
        uiTemplate: "Real-time status updates",
      },
      {
        featureSlug: "continuous-sync",
        displayName: "Continuous Data Sync",
        featureType: "boolean",
        description: "Continuous tracker to backend data synchronization",
        uiTemplate: "Continuous tracker sync",
      },

      // ---------------- Device & Tracker ----------------
      {
        featureSlug: "multi-device-support",
        displayName: "Multi Device Support",
        featureType: "boolean",
        description: "Employees can track work from multiple laptops",
        uiTemplate: "Multi-device tracking",
      },
      {
        featureSlug: "device-registration",
        displayName: "Device Registration",
        featureType: "boolean",
        description: "Secure email-based device registration and activation",
        uiTemplate: "Secure device registration",
      },
      {
        featureSlug: "device-validation",
        displayName: "Device Validation",
        featureType: "boolean",
        description: "Device validation required before tracking begins",
        uiTemplate: "Device validation",
      },
      {
        featureSlug: "tracker-verification",
        displayName: "Tracker Verification",
        featureType: "boolean",
        description: "Company-based tracker token verification",
        uiTemplate: "Tracker verification",
      },
      {
        featureSlug: "heartbeat-monitoring",
        displayName: "Heartbeat Monitoring",
        featureType: "boolean",
        description: "Device heartbeat monitoring for tracker health",
        uiTemplate: "Device heartbeat monitoring",
      },
      {
        featureSlug: "background-monitoring",
        displayName: "Background Monitoring Services",
        featureType: "boolean",
        description: "Background activity, upload and heartbeat threads",
        uiTemplate: "Background monitoring services",
      },

      // ---------------- Admin Management ----------------
      {
        featureSlug: "member-management",
        displayName: "Member Management",
        featureType: "boolean",
        description: "Add, edit and remove employees from admin panel",
        uiTemplate: "Employee management",
      },
      {
        featureSlug: "department-position",
        displayName: "Department & Position",
        featureType: "boolean",
        description: "Assign departments and positions to employees",
        uiTemplate: "Department & role assignment",
      },
      {
        featureSlug: "member-search",
        displayName: "Member Search & Filter",
        featureType: "boolean",
        description: "Search and filter employees",
        uiTemplate: "Member search and filtering",
      },
      {
        featureSlug: "csv-import",
        displayName: "Bulk Import",
        featureType: "boolean",
        description: "Bulk employee creation via CSV upload",
        uiTemplate: "CSV bulk import",
      },

      // ---------------- Security ----------------
      {
        featureSlug: "secure-authentication",
        displayName: "JWT Authentication",
        featureType: "boolean",
        description: "Secure admin authentication using JWT",
        uiTemplate: "Secure admin login",
      },
      {
        featureSlug: "workflow-validation",
        displayName: "Tracker Workflow Validation",
        featureType: "boolean",
        description: "End-to-end tracker workflow validation",
        uiTemplate: "End-to-end tracker validation",
      },

      // ---------------- UI & UX ----------------
      {
        featureSlug: "responsive-ui",
        displayName: "Responsive Dashboard",
        featureType: "boolean",
        description: "Responsive management dashboard and pages",
        uiTemplate: "Responsive dashboard",
      },
      {
        featureSlug: "neumorphic-ui",
        displayName: "Modern UI Design",
        featureType: "boolean",
        description: "Modern neumorphic user interface design",
        uiTemplate: "Modern UI design",
      },
      {
        featureSlug: "validated-punch-popup",
        displayName: "Validated Punch Popup",
        featureType: "boolean",
        description: "Punch in/out popup with validation checks",
        uiTemplate: "Validated punch popup",
      }
    ]
  },

  //---------------------------Meethub Feature registry--------------------------------
  {
    productId: "69589df2e70228ef3c25f26a",
    productName: "MeetHub",
    features: [
      // --------------------
      // LIMITS
      // --------------------
      {
        featureSlug: "participant-limit",
        displayName: "Participants",
        featureType: "limit",
        unit: "participants",
        description: "Maximum number of participants per meeting",
        uiTemplate: "Includes {value} participants",
      },
      {
        featureSlug: "user-limit",
        displayName: "Maximum Users",
        featureType: "limit",
        unit: "users",
        description: "Maximum number of users allowed",
        uiTemplate: "Includes {value} users",
      },
      {
        featureSlug: "meeting-duration-limit",
        displayName: "Meeting Duration",
        featureType: "limit",
        unit: "minutes",
        description: "Maximum meeting duration",
        uiTemplate: "Up to {value} Minutes per meeting",
      },
      {
        featureSlug: "Meetingno-limit",
        displayName: "Maximum Meetings",
        featureType: "limit",
        unit: "meeting",
        description: "Maximum number of meetings allowed",
        uiTemplate: "Includes {value} meetings",
      },
      {
        featureSlug: "storage-limit",
        displayName: "Recording Storage",
        featureType: "limit",
        unit: "MB",
        description: "Total storage for recordings and transcripts",
        uiTemplate: "Up to {value} MB storage",
      },

      // --------------------
      // CORE MEETING FEATURES
      // --------------------
      {
        featureSlug: "real-time-transcription",
        displayName: "Real-Time Transcription",
        featureType: "boolean",
        description: "Live audio-to-text transcription during meetings",
        uiTemplate: "Real-time transcription",
      },
      {
        featureSlug: "ai-summary",
        displayName: "AI Meeting Summary",
        featureType: "boolean",
        description: "AI-generated meeting summaries powered by Phi-3 Mini",
        uiTemplate: "AI meeting summary",
      },
      {
        featureSlug: "todo-generation",
        displayName: "Todo List Generation",
        featureType: "boolean",
        description: "AI-generated action items and todo lists",
        uiTemplate: "Auto-generated todo lists",
      },
      {
        featureSlug: "transcript-history",
        displayName: "Transcript History",
        featureType: "boolean",
        description: "Full meeting transcript with timestamps",
        uiTemplate: "Complete transcript history",
      },

      {
        featureSlug: "transcript-export",
        displayName: "Transcript Export",
        featureType: "boolean",
        description: "Export meeting transcripts",
        uiTemplate: "Transcript export",
      },
      {
        featureSlug: "summary-export",
        displayName: "Summary Export",
        featureType: "boolean",
        description: "Export AI-generated summaries",
        uiTemplate: "Summary export",
      },
    
    ],
  },

// -------------------------------Callifo---------------------------------------------
  {
    productId: "6958ee26be14694144dfb879",
    productName: "Callifo",
    features: [

      // --------------------
      // LIMITS
      // --------------------
      {
        featureSlug: "user-limit",
        displayName: "Users",
        featureType: "limit",
        unit: "users",
        description: "Maximum number of sales users allowed",
        uiTemplate: "Includes {value} users",
      },
      {
        featureSlug: "call-log-limit",
        displayName: "Call Logs",
        featureType: "limit",
        unit: "calls",
        description: "Maximum call logs stored per month",
        uiTemplate: "Up to {value} call logs per month",
      },

      // --------------------
      // CALL LOG MANAGEMENT
      // --------------------
      {
        featureSlug: "call-log-capture",
        displayName: "Automatic Call Logging",
        featureType: "boolean",
        description: "Automatically capture call details from device",
        uiTemplate: "Automatic call logging",
      },
      {
        featureSlug: "call-direction-tracking",
        displayName: "Call Direction Tracking",
        featureType: "boolean",
        description: "Track incoming, outgoing and missed calls",
        uiTemplate: "Incoming, outgoing & missed call tracking",
      },
      {
        featureSlug: "call-duration-tracking",
        displayName: "Call Duration Tracking",
        featureType: "boolean",
        description: "Track call duration and timestamps",
        uiTemplate: "Call duration & timestamp tracking",
      },
      {
        featureSlug: "sim-tracking",
        displayName: "SIM Tracking",
        featureType: "boolean",
        description: "Track SIM used for each call",
        uiTemplate: "SIM-wise call tracking",
      },

      // --------------------
      // BITRIX24 CRM INTEGRATION
      // --------------------
      {
        featureSlug: "bitrix-lead-sync",
        displayName: "Bitrix24 Lead Sync",
        featureType: "boolean",
        description: "Automatic creation and update of leads in Bitrix24",
        uiTemplate: "Bitrix24 lead synchronization",
      },
      {
        featureSlug: "bitrix-timeline-logging",
        displayName: "Call Timeline Logging",
        featureType: "boolean",
        description: "Log call activity on Bitrix24 lead timeline",
        uiTemplate: "Call activity logged in Bitrix24 timeline",
      },
      {
        featureSlug: "bitrix-webhooks",
        displayName: "Webhook Integration",
        featureType: "boolean",
        description: "Webhook-based real-time CRM sync",
        uiTemplate: "Webhook-based CRM integration",
      },

      // --------------------
      // ANALYTICS & REPORTING
      // --------------------
      {
        featureSlug: "basic-analytics",
        displayName: "Basic Analytics",
        featureType: "boolean",
        description: "View basic call statistics",
        uiTemplate: "Basic call analytics",
      },
      {
        featureSlug: "advanced-analytics",
        displayName: "Advanced Analytics",
        featureType: "boolean",
        description: "Advanced analytics and performance insights",
        uiTemplate: "Advanced call analytics & insights",
      },
      {
        featureSlug: "missed-call-reports",
        displayName: "Missed Call Reports",
        featureType: "boolean",
        description: "Reports for missed calls",
        uiTemplate: "Missed call analytics",
      },
      {
        featureSlug: "user-performance-reports",
        displayName: "User Performance",
        featureType: "boolean",
        description: "Performance reports per sales user",
        uiTemplate: "Per-user performance analytics",
      },

      // --------------------
      // WEB DASHBOARD
      // --------------------
      {
        featureSlug: "admin-dashboard",
        displayName: "Admin Dashboard",
        featureType: "boolean",
        description: "Web dashboard for admins and managers",
        uiTemplate: "Admin & manager web dashboard",
      },
      {
        featureSlug: "role-based-dashboard",
        displayName: "Role-Based Access",
        featureType: "boolean",
        description: "Different dashboards for admin, manager and owner",
        uiTemplate: "Role-based dashboards",
      },

      // --------------------
      // MOBILE APPLICATION
      // --------------------
      {
        featureSlug: "android-app",
        displayName: "Android App",
        featureType: "boolean",
        description: "Flutter-based Android application",
        uiTemplate: "Android mobile app",
      },
      {
        featureSlug: "real-time-sync",
        displayName: "Real-Time Sync",
        featureType: "boolean",
        description: "Real-time sync with backend and CRM",
        uiTemplate: "Real-time data synchronization",
      },

      // --------------------
      // ENTERPRISE
      // --------------------
      {
        featureSlug: "white-label",
        displayName: "White Label",
        featureType: "boolean",
        description: "Remove Callifo branding",
        uiTemplate: "White-label solution",
      },
      {
        featureSlug: "advanced-security",
        displayName: "Advanced Security",
        featureType: "boolean",
        description: "Enhanced security controls and audit logs",
        uiTemplate: "Advanced security features",
      },
      {
        featureSlug: "dedicated-support",
        displayName: "Dedicated Support",
        featureType: "boolean",
        description: "Priority enterprise support",
        uiTemplate: "Dedicated enterprise support",
      },
    ],
  },

 // --------------------------------------Tally----------------------------------------------------
  {
    productId: "695902cfc240b17f16c3d716",
    productName: "Tally_Connect",
    features: [

      // --------------------
      // LIMITS
      // --------------------
      {
        featureSlug: "user-limit",
        displayName: "Users",
        featureType: "limit",
        unit: "users",
        description: "Maximum number of users allowed",
        uiTemplate: "Includes {value} users",
      },
      {
        featureSlug: "company-limit",
        displayName: "Companies",
        featureType: "limit",
        unit: "companies",
        description: "Number of Tally companies supported",
        uiTemplate: "Up to {value} companies",
      },
      {
        featureSlug: "auto-sync",
        displayName: "Auto Sync",
        featureType: "limit",
        unit: "minutes",
        description: "Automatically sync data",
        uiTemplate: "Auto sync in {value} min",
      },

      // --------------------
      // DASHBOARD
      // --------------------
      {
        featureSlug: "interactive-dashboard",
        displayName: "Interactive Dashboard",
        featureType: "boolean",
        description: "Central dashboard with financial insights",
        uiTemplate: "Interactive financial dashboard",
      },
      {
        featureSlug: "monthly-summary",
        displayName: "Monthly Summary",
        featureType: "boolean",
        description: "Monthly financial overview and summaries",
        uiTemplate: "Monthly financial summary",
      },
      {
        featureSlug: "last-sync-dashboard",
        displayName: "Last Sync Time",
        featureType: "boolean",
        description: "Displays last Tally sync time on dashboard",
        uiTemplate: "Last sync time visible",
      },

      // --------------------
      // TALLY DATA INTEGRATION
      // --------------------
      {
        featureSlug: "agent-exe-integration",
        displayName: "Agent.exe Integration",
        featureType: "boolean",
        description: "Integration with Tally Prime using agent.exe",
        uiTemplate: "Agent-based integration",
      },
      {
        featureSlug: "custom-field-extraction",
        displayName: "Custom Field Extraction",
        featureType: "boolean",
        description: "Extract data from any custom field in Tally",
        uiTemplate: "Custom field extraction",
      },
      {
        featureSlug: "contact-auto-detection",
        displayName: "Phone & Email Auto Detection",
        featureType: "boolean",
        description: "Detect phone numbers and email IDs from address fields",
        uiTemplate: "Auto-detect phone & email",
      },

    // --------------------
    // TALLY DATA INTEGRATION
    // --------------------
    {
      featureSlug: "agent-exe-integration",
      displayName: "Agent.exe Integration",
      featureType: "boolean",
      description: "Integration with Tally Prime using agent.exe",
      uiTemplate: "Agent-based integration",
    },
    {
      featureSlug: "custom-field-extraction",
      displayName: "Custom Field Extraction",
      featureType: "boolean",
      description: "Extract data from any custom field in Tally",
      uiTemplate: "Custom field extraction",
    },
    {
      featureSlug: "contact-auto-detection",
      displayName: "Phone & Email Auto Detection",
      featureType: "boolean",
      description: "Detect phone numbers and email IDs from address fields",
      uiTemplate: "Auto-detect phone & email",
    },

    // --------------------
    // LEDGERS & VOUCHERS
    // --------------------
    {
      featureSlug: "ledger-list",
      displayName: "Tally Ledger List",
      featureType: "boolean",
      description: "View and sync ledger list from Tally",
      uiTemplate: "Tally ledger list access",
    },
    {
      featureSlug: "voucher-explorer",
      displayName: "Voucher Explorer",
      featureType: "boolean",
      description: "Explore and filter vouchers from Tally",
      uiTemplate: "Voucher explorer",
    },
    {
      featureSlug: "voucher-drilldown",
      displayName: "Voucher Drilldown",
      featureType: "boolean",
      description: "Detailed voucher-level insights",
      uiTemplate: "Voucher drilldown view",
    },

      // --------------------
      // REPORTING & EXPORT
      // --------------------
      {
        featureSlug: "basic-reporting",
        displayName: "Basic Reports",
        featureType: "boolean",
        description: "Reports available across all modules",
        uiTemplate: "Basic reports",
      },
      {
        featureSlug: "advanced-reporting",
        displayName: "Advanced Reports",
        featureType: "boolean",
        description: "Advanced and customizable reports",
        uiTemplate: "Advanced financial reports",
      },
      {
        featureSlug: "csv-export",
        displayName: "CSV Export",
        featureType: "boolean",
        description: "Download reports in CSV format",
        uiTemplate: "CSV export",
      },
      {
        featureSlug: "pdf-export",
        displayName: "PDF Export",
        featureType: "boolean",
        description: "Download reports in PDF format",
        uiTemplate: "PDF export",
      },

      // --------------------
      // USER & ADMIN MANAGEMENT
      // --------------------
      {
        featureSlug: "view-user-details",
        displayName: "View User Details",
        featureType: "boolean",
        description: "Admin can view user name and email ID",
        uiTemplate: "User details visible",
      },
      {
        featureSlug: "user-create-delete",
        displayName: "User Create / Delete",
        featureType: "boolean",
        description: "Admin can create or delete users anytime",
        uiTemplate: "User creation & deletion",
      },
      {
        featureSlug: "full-admin-control",
        displayName: "Full Administrative Control",
        featureType: "boolean",
        description: "Complete administrative control",
        uiTemplate: "Full admin control",
      },

      // --------------------
      // MULTI-COMPANY MANAGEMENT
      // --------------------
      {
        featureSlug: "multi-company-view",
        displayName: "Multi-Company View",
        featureType: "boolean",
        description: "Separate view for each company",
        uiTemplate: "Multi-company view",
      },
      {
        featureSlug: "company-user-assignment",
        displayName: "Company-wise User Assignment",
        featureType: "boolean",
        description: "Assign users to specific companies",
        uiTemplate: "Company-wise user assignment",
      },

      // --------------------
      // ROLE-BASED ACCESS CONTROL
      // --------------------
      {
        featureSlug: "role-based-access",
        displayName: "Role-Based Access",
        featureType: "boolean",
        description: "User role and permission management",
        uiTemplate: "Role-based access control",
      },
      {
        featureSlug: "row-level-access",
        displayName: "Row-Level Access",
        featureType: "boolean",
        description: "Hide or show rows per user",
        uiTemplate: "Row-level access",
      },
      {
        featureSlug: "settings",
        displayName: "Settings-Level Access",
        featureType: "boolean",
        description: "Manage Settings",
        uiTemplate: "Manage your Settings",
      },
      {
        featureSlug: "ledger-access-control",
        displayName: "Ledger Access Control",
        featureType: "boolean",
        description: "Assign specific ledger access",
        uiTemplate: "Ledger-level access",
      },
      {
        featureSlug: "voucher-access-control",
        displayName: "Voucher Access Control",
        featureType: "boolean",
        description: "Assign specific voucher access",
        uiTemplate: "Voucher-level access",
      },
      {
        featureSlug: "order-access-control",
        displayName: "Order Access Control",
        featureType: "boolean",
        description: "Assign specific order access",
        uiTemplate: "Order-level access",
      },
      {
        featureSlug: "inventory-access-control",
        displayName: "Inventory Access Control",
        featureType: "boolean",
        description: "Assign specific inventory access",
        uiTemplate: "Inventory-level access",
      },

      // --------------------
      // EMAIL, SECURITY & MONITORING
      // --------------------
      {
        featureSlug: "email-credentials",
        displayName: "Email Credentials on User Creation",
        featureType: "boolean",
        description: "Send User ID and password via email",
        uiTemplate: "Email credentials",
      },
      {
        featureSlug: "permission-update-email",
        displayName: "Permission Update Notification",
        featureType: "boolean",
        description: "Email notification on permission updates",
        uiTemplate: "Permission update email",
      },
      {
        featureSlug: "otp-login-activation",
        displayName: "OTP Based Login",
        featureType: "boolean",
        description: "OTP login required to activate updated access",
        uiTemplate: "OTP-based login",
      },
      {
        featureSlug: "logged-in-user-tracking",
        displayName: "Logged-in User Tracking",
        featureType: "boolean",
        description: "Track logged-in users",
        uiTemplate: "Login tracking",
      },
      {
        featureSlug: "permission-monitoring",
        displayName: "Permission Monitoring",
        featureType: "boolean",
        description: "Monitor granted permissions",
        uiTemplate: "Permission monitoring",
      },
      {
        featureSlug: "access-verification",
        displayName: "Access Activation Verification",
        featureType: "boolean",
        description: "Verify access activation",
        uiTemplate: "Access verification",
      },

      // --------------------
      // ENTERPRISE
      // --------------------
      {
        featureSlug: "audit-logs",
        displayName: "Audit Logs",
        featureType: "boolean",
        description: "Track user and system activity",
        uiTemplate: "Audit logs",
      },
    ],
  },
  // --------------------------------------Intro India Mart ----------------------------------------------------
  {
    productId: "699934b5597c295a00bb5c39",
    productName: "Intro_Indiamart",
    features: [

      // ------------------------------------------------------------------
      // LEAD PROCESSING LIMITS
      // ------------------------------------------------------------------
      {
        featureSlug: "lead-limit",
        displayName: "Monthly Lead Processing",
        featureType: "limit",
        unit: "leads",
        description: "Maximum number of IndiaMART leads that can be processed per month",
        uiTemplate: "Up to {value} leads per month",
      },

      {
        featureSlug: "trial-duration",
        displayName: "Trial Duration",
        featureType: "limit",
        unit: "days",
        description: "Number of days trial access is active",
        uiTemplate: "{value} days free trial",
      },

      // ------------------------------------------------------------------
      // CRM CONFIGURATION TYPE
      // ------------------------------------------------------------------
      {
        featureSlug: "single-crm-config",
        displayName: "Single CRM Configuration",
        featureType: "boolean",
        description: "Connect and configure a single CRM platform",
        uiTemplate: "Single CRM configuration",
      },

      // ------------------------------------------------------------------
      // SYNC ENGINE
      // (MOST IMPORTANT FEATURE OF PRODUCT)
      // ------------------------------------------------------------------
      {
        featureSlug: "lead-sync-enabled",
        displayName: "Automatic Lead Sync",
        featureType: "boolean",
        description: "Automatically fetch and push IndiaMART leads to connected CRM",
        uiTemplate: "Automatic lead synchronization",
      },

      {
        featureSlug: "sync-interval",
        displayName: "Lead Sync Interval",
        featureType: "limit",
        unit: "minutes",
        description: "Interval at which system checks and fetches new leads",
        uiTemplate: "Sync every {value} minutes",
      },

      {
        featureSlug: "high-priority-processing",
        displayName: "High Priority Processing",
        featureType: "boolean",
        description: "Prioritized processing queue for faster lead delivery",
        uiTemplate: "Faster lead processing",
      },
      {
        featureSlug: "unlimited-lead",
        displayName: "Unlimited Lead",
        featureType: "boolean",
        description: "Get Unlimited Lead",
        uiTemplate: "Unlimited Lead",
      },

      {
        featureSlug: "retry-logic",
        displayName: "Intelligent Retry Delivery",
        featureType: "boolean",
        description: "Automatically retry failed lead deliveries to CRM",
        uiTemplate: "Intelligent retry logic",
      },

      {
        featureSlug: "high-reliability-pipeline",
        displayName: "Reliable Delivery Pipeline",
        featureType: "boolean",
        description: "Queue-based reliable lead delivery system",
        uiTemplate: "High reliability delivery pipeline",
      },

      // ------------------------------------------------------------------
      // CRM INTEGRATION
      // ------------------------------------------------------------------
      {
        featureSlug: "multi-crm-support",
        displayName: "Multi CRM Integration",
        featureType: "boolean",
        description: "Connect and sync leads to multiple CRM platforms",
        uiTemplate: "Multi-CRM support",
      },

      {
        featureSlug: "duplicate-prevention",
        displayName: "Duplicate Lead Prevention",
        featureType: "boolean",
        description: "Prevent duplicate leads from being created in CRM",
        uiTemplate: "Duplicate lead prevention",
      },

      {
        featureSlug: "field-mapping",
        displayName: "Custom Workflow",
        featureType: "boolean",
        description: "Map IndiaMART lead fields to CRM fields",
        uiTemplate: "Custom Workflow",
      },

      // ------------------------------------------------------------------
      // WORKFLOW AUTOMATION
      // ------------------------------------------------------------------
      {
        featureSlug: "custom-workflows",
        displayName: "Workflow Automation",
        featureType: "boolean",
        description: "Trigger workflows after lead arrival",
        uiTemplate: "Custom workflows",
      },

      // ------------------------------------------------------------------
      // DASHBOARD ACCESS
      // ------------------------------------------------------------------
      {
        featureSlug: "dashboard-access",
        displayName: "Dashboard Access",
        featureType: "boolean",
        description: "Access to lead monitoring and evaluation dashboard",
        uiTemplate: "Evaluation dashboard access",
      },

      // ------------------------------------------------------------------
      // SUPPORT LEVELS
      // ------------------------------------------------------------------
      {
        featureSlug: "email-support",
        displayName: "Email Support",
        featureType: "boolean",
        description: "Customer support via email",
        uiTemplate: "Email support",
      },
      {
        featureSlug: "priority-support",
        displayName: "Priority Support",
        featureType: "boolean",
        description: "Faster response support",
        uiTemplate: "Priority support",
      },

      {
        featureSlug: "premium-support",
        displayName: "Premium Support",
        featureType: "boolean",
        description: "Dedicated premium support assistance",
        uiTemplate: "Premium support",
      }
    ],
  },

  // --------------------------------------HRMS--------------------------------------------------
  {
    productId: "69b7e431a01880ebe871e5d0", 
    productName: "HRMS",
    features: [

      // =====================
      // CORE LIMITS
      // =====================
      {
        featureSlug: "user-limit",
        displayName: "Minimum Users",
        featureType: "limit",
        unit: "users",
        description: "Minimum number of users required for the plan",
        uiTemplate: "Minimum {value} users",
      },

      // =====================
      // DASHBOARD & OVERVIEW
      // =====================
      {
        featureSlug: "dashboard-kpi",
        displayName: "Dashboard KPI Overview",
        featureType: "boolean",
        description: "High-level KPI overview on the main dashboard",
        uiTemplate: "Dashboard KPI overview",
      },

      // =====================
      // JOB & CANDIDATE MANAGEMENT
      // =====================
      {
        featureSlug: "job-postings",
        displayName: "Job Postings & Candidate Applications",
        featureType: "boolean",
        description: "Create job postings and manage candidate applications",
        uiTemplate: "Job postings & candidate applications",
      },
      {
        featureSlug: "kanban-pipeline",
        displayName: "Kanban Recruitment Pipeline",
        featureType: "boolean",
        description: "Visual Kanban board for recruitment pipeline management",
        uiTemplate: "Kanban recruitment pipeline",
      },
      {
        featureSlug: "basic-candidate-profiles",
        displayName: "Basic Candidate Profiles",
        featureType: "boolean",
        description: "Create and manage basic candidate profiles",
        uiTemplate: "Basic candidate profiles",
      },
      {
        featureSlug: "complete-candidate-detail",
        displayName: "Complete Candidate Detail Page",
        featureType: "boolean",
        description: "Full candidate detail page with all information",
        uiTemplate: "Complete candidate detail page",
      },
      {
        featureSlug: "add-reject-candidates",
        displayName: "Add / Reject Candidates",
        featureType: "boolean",
        description: "Add new candidates or reject existing ones",
        uiTemplate: "Add / reject candidates",
      },
      {
        featureSlug: "bulk-candidate-import",
        displayName: "Bulk Candidate Import / Export",
        featureType: "boolean",
        description: "Import and export candidates in bulk",
        uiTemplate: "Bulk candidate import/export",
      },

      // =====================
      // INTERVIEW MANAGEMENT
      // =====================
      {
        featureSlug: "manual-interview-tracking",
        displayName: "Manual Interview Tracking",
        featureType: "boolean",
        description: "Manually track interview progress for candidates",
        uiTemplate: "Manual interview tracking",
      },
      {
        featureSlug: "interview-rounds",
        displayName: "Interview Rounds & Feedback System",
        featureType: "boolean",
        description: "Manage multiple interview rounds with feedback collection",
        uiTemplate: "Interview rounds & feedback system",
      },
      {
        featureSlug: "skip-round-advance-stage",
        displayName: "Skip Round / Advance Stage Actions",
        featureType: "boolean",
        description: "Skip interview rounds or advance candidates to next stage",
        uiTemplate: "Skip round / advance stage actions",
      },
      {
        featureSlug: "upcoming-interview-notifications",
        displayName: "Upcoming Interview Notifications",
        featureType: "boolean",
        description: "Notifications for upcoming scheduled interviews",
        uiTemplate: "Upcoming interview notifications",
      },
      {
        featureSlug: "background-verification",
        displayName: "Background Verification Stage",
        featureType: "boolean",
        description: "Dedicated stage for background verification in hiring pipeline",
        uiTemplate: "Background verification stage",
      },

      // =====================
      // STAGE & HISTORY
      // =====================
      {
        featureSlug: "stage-history-timeline",
        displayName: "Stage History Timeline",
        featureType: "boolean",
        description: "Timeline view of candidate stage history",
        uiTemplate: "Stage history timeline",
      },
      {
        featureSlug: "offer-status-tracking",
        displayName: "Offer Status Tracking with Email Communication",
        featureType: "boolean",
        description: "Track offer status and trigger email communications",
        uiTemplate: "Offer status tracking with email communication",
      },
      {
        featureSlug: "mark-hired-automation",
        displayName: "Mark Candidate as Hired Automation",
        featureType: "boolean",
        description: "Automate marking candidates as hired",
        uiTemplate: "Mark candidate as hired automation",
      },

      // =====================
      // ONBOARDING
      // =====================
      {
        featureSlug: "onboarding-checklist",
        displayName: "Onboarding Checklist Tracking",
        featureType: "boolean",
        description: "Track onboarding tasks via a checklist",
        uiTemplate: "Onboarding checklist tracking",
      },

      // =====================
      // NOTIFICATIONS & REMINDERS
      // =====================
      {
        featureSlug: "email-reminders-basic",
        displayName: "Email Reminders",
        featureType: "boolean",
        description: "Basic email reminders for candidates and recruiters",
        uiTemplate: "Email reminders ",
      },
      {
        featureSlug: "email-document-reminders",
        displayName: "Email & Document Reminders",
        featureType: "boolean",
        description: "Reminders for emails and required documents",
        uiTemplate: "Email & document reminders",
      },

      // =====================
      // SALARY & VISIBILITY
      // =====================
      {
        featureSlug: "role-based-salary-visibility",
        displayName: "Role-Based Salary Visibility",
        featureType: "boolean",
        description: "Control salary visibility based on user roles",
        uiTemplate: "Role-based salary visibility",
      },

      // =====================
      // RECRUITER MANAGEMENT
      // =====================
      {
        featureSlug: "recruiter-ownership",
        displayName: "Recruiter Ownership Enforcement",
        featureType: "boolean",
        description: "Enforce recruiter ownership of job postings and candidates",
        uiTemplate: "Recruiter ownership enforcement",
      },
      {
        featureSlug: "recruiter-performance-reports",
        displayName: "Recruiter Performance Reports",
        featureType: "boolean",
        description: "Reports on recruiter performance metrics",
        uiTemplate: "Recruiter performance reports",
      },

      // =====================
      // ANALYTICS & REPORTING
      // =====================
      {
        featureSlug: "selection-rate-analytics",
        displayName: "Selection Rate Analytics",
        featureType: "boolean",
        description: "Analytics on candidate selection rates",
        uiTemplate: "Selection rate analytics",
      },
      {
        featureSlug: "export-reports-excel",
        displayName: "Export Reports to Excel",
        featureType: "boolean",
        description: "Export recruitment reports to Excel format",
        uiTemplate: "Export reports to Excel",
      },
      {
        featureSlug: "advanced-filters-date-ranges",
        displayName: "Advanced Filters & Date Ranges",
        featureType: "boolean",
        description: "Advanced filtering with custom date range selection",
        uiTemplate: "Advanced filters & date ranges",
      },

      // =====================
      // USER & ROLE MANAGEMENT
      // =====================
      {
        featureSlug: "admin-user-role-management",
        displayName: "Admin User & Role Management",
        featureType: "boolean",
        description: "Manage admin users and assign roles",
        uiTemplate: "Admin user & role management",
      },
      {
        featureSlug: "permissions-control",
        displayName: "Permissions Control",
        featureType: "boolean",
        description: "Granular permissions control for salary, edit and move actions",
        uiTemplate: "Permissions control (salary / edit / move)",
      },
      {
        featureSlug: "custom-roles-permissions",
        displayName: "Custom Roles & Permissions",
        featureType: "boolean",
        description: "Define custom roles with granular permission settings",
        uiTemplate: "Custom roles & permissions",
      },

      // =====================
      // DEPARTMENT & JOB MANAGEMENT
      // =====================
      {
        featureSlug: "department-wise-job-management",
        displayName: "Department-wise Job Management",
        featureType: "boolean",
        description: "Manage job postings and hiring per department",
        uiTemplate: "Department-wise job management",
      },

      // =====================
      // EMPLOYEE REFERRAL
      // =====================
      {
        featureSlug: "employee-referral-tracking",
        displayName: "Employee Referral Tracking",
        featureType: "boolean",
        description: "Track and manage employee referrals",
        uiTemplate: "Employee referral tracking",
      },

      // =====================
      // ENTERPRISE & INTEGRATIONS
      // =====================
      {
        featureSlug: "custom-hiring-workflows",
        displayName: "Custom Hiring Workflows",
        featureType: "boolean",
        description: "Build fully customized hiring workflows",
        uiTemplate: "Custom hiring workflows",
      },
      {
        featureSlug: "erp-sync",
        displayName: "Custom ERP Sync",
        featureType: "boolean",
        description: "Sync HRMS data with custom ERP systems",
        uiTemplate: "Custom ERP Sync",
      },
      {
        featureSlug: "priority-support",
        displayName: "Priority Support",
        featureType: "boolean",
        description: "Priority customer support for enterprise clients",
        uiTemplate: "Priority support",
      },
      {
        featureSlug: "cloud-hosted-solution",
        displayName: "Cloud-Hosted Solution",
        featureType: "boolean",
        description: "Cloud-hosted deployment (Early Access)",
        uiTemplate: "Cloud-hosted solution (Early Access)",
      },
    ],
  },

  //---------------------------------------------Tally-Bitrix MIddleware-------------------------------------------
  {
    productId: "69ba90211cf0356ba779b317",
    productName: "TallyBitrixSync",
    features: [
  
      // ─────────────────────────────────────────────────────────────────────────
      // CORE LIMITS
      // ─────────────────────────────────────────────────────────────────────────
      {
        featureSlug: "user-limit",
        displayName: "Users",
        featureType: "limit",
        unit: "users",
        description: "Maximum number of Bitrix24 users whose records are synced",
        uiTemplate: "Includes {value} users",
      },
      {
        featureSlug: "company-limit",
        displayName: "Tally Companies",
        featureType: "limit",
        unit: "companies",
        description: "Number of Tally companies supported for integration",
        uiTemplate: "Up to {value} Tally companies",
      },
      {
        featureSlug: "auto-sync",
        displayName: "Auto Sync Interval",
        featureType: "limit",
        unit: "minutes",
        description: "Frequency at which outstanding balances are automatically fetched from Tally",
        uiTemplate: "Auto sync every {value} minutes",
      },
  
      // ─────────────────────────────────────────────────────────────────────────
      // COMPANY / CONTACT SYNC
      // ─────────────────────────────────────────────────────────────────────────
      {
        featureSlug: "contact-sync",
        displayName: "Contact Sync",
        featureType: "boolean",
        description: "Sync Bitrix24 Contact records to Tally ledgers and keep them updated bi-directionally",
        uiTemplate: "Bitrix24 contact ↔ Tally ledger sync",
      },
      {
        featureSlug: "company-sync",
        displayName: "Company Sync",
        featureType: "boolean",
        description: "Sync Bitrix24 Company records to Tally ledgers and keep them updated bi-directionally",
        uiTemplate: "Bitrix24 company ↔ Tally ledger sync",
      },
      {
        featureSlug: "ledger-creation",
        displayName: "Auto Ledger Creation in Tally",
        featureType: "boolean",
        description: "Automatically create a Tally ledger when a Company or Contact is created in Bitrix24",
        uiTemplate: "Auto ledger creation in Tally",
      },
      {
        featureSlug: "bidirectional-sync",
        displayName: "Bi-Directional Sync",
        featureType: "boolean",
        description: "Changes in either Bitrix24 or Tally are reflected in the other system automatically",
        uiTemplate: "Two-way data synchronization",
      },
  
      // ─────────────────────────────────────────────────────────────────────────
      // QUOTATION SYNC
      // ─────────────────────────────────────────────────────────────────────────
      {
        featureSlug: "quotation-sync",
        displayName: "Quotation Sync",
        featureType: "boolean",
        description: "Automatically push Quotations created in Bitrix24 to Tally on creation",
        uiTemplate: "Bitrix24 quotation → Tally sync",
      },
  
      // ─────────────────────────────────────────────────────────────────────────
      // SALES INVOICE SYNC
      // ─────────────────────────────────────────────────────────────────────────
      {
        featureSlug: "invoice-sync",
        displayName: "Sales Invoice Sync",
        featureType: "boolean",
        description: "Automatically push Sales Invoices created in Bitrix24 to Tally",
        uiTemplate: "Bitrix24 invoice → Tally sync",
      },

      // ─────────────────────────────────────────────────────────────────────────
      // INVENTORY SYNC
      // ─────────────────────────────────────────────────────────────────────────
      {
        featureSlug: "inventory-sync",
        displayName: "Inventory Sync",
        featureType: "boolean",
        description: "Automatically push Inventory",
        uiTemplate: "Inventory sync",
      },

       // ─────────────────────────────────────────────────────────────────────────
      // PAYMENT RECEIVED SYNC
      // ─────────────────────────────────────────────────────────────────────────
      {
        featureSlug: "payment-sync",
        displayName: "Payment Received Sync",
        featureType: "boolean",
        description: "Sync payment receipts from Tally to update Bitrix24 deals — marks deal as Won when fully paid",
        uiTemplate: "Payment receipt sync (Tally → Bitrix24 deals)",
      },
  
      // ─────────────────────────────────────────────────────────────────────────
      // BILL-WISE OUTSTANDING SYNC
      // ─────────────────────────────────────────────────────────────────────────
      {
        featureSlug: "outstanding-sync",
        displayName: "Outstanding Bills Sync",
        featureType: "boolean",
        description: "Fetch bill-wise outstanding balances from Tally and update Bitrix24 deal records",
        uiTemplate: "Tally outstanding → Bitrix24 deals",
      },
  
      // ─────────────────────────────────────────────────────────────────────────
      // DEAL CREATION & FIELD MAPPING
      // ─────────────────────────────────────────────────────────────────────────
      {
        featureSlug: "bill-as-deal",
        displayName: "Bill as Deal",
        featureType: "boolean",
        description: "Convert each Tally bill / invoice into a Bitrix24 Deal automatically",
        uiTemplate: "Tally bill → Bitrix24 deal conversion",
      },
      {
        featureSlug: "deal-field-mapping",
        displayName: "Deal Field Mapping",
        featureType: "boolean",
        description: "Map Tally invoice fields — Bill Date, Amount, Due Date, Days Pending — to Bitrix24 Deal fields",
        uiTemplate: "Invoice fields mapped to deal (date, amount, due date, days pending)",
      },
      {
        featureSlug: "customer-details-mapping",
        displayName: "Customer Details Mapping",
        featureType: "boolean",
        description: "Map Tally ledger customer name and contact info to the corresponding Bitrix24 Deal",
        uiTemplate: "Customer name & contact linked to deal",
      },
      {
        featureSlug: "duplicate-prevention",
        displayName: "Duplicate Record Prevention",
        featureType: "boolean",
        description: "Prevent duplicate Company, Contact, or Deal records during sync using unique key matching",
        uiTemplate: "Duplicate record prevention",
      },
  
      // ─────────────────────────────────────────────────────────────────────────
      // CRM PIPELINE
      // ─────────────────────────────────────────────────────────────────────────
      {
        featureSlug: "pipeline-auto-setup",
        displayName: "Auto Pipeline Setup",
        featureType: "boolean",
        description: "Automatically create the Tally Invoice Pipeline in Bitrix24 with all 5 stages on integration setup",
        uiTemplate: "Auto pipeline creation in Bitrix24",
      },
      {
        featureSlug: "pipeline-stages",
        displayName: "Pipeline Stage Management",
        featureType: "boolean",
        description: "Manage 5 deal stages: Invoice Created → Payment Pending → Due Soon → Overdue → Paid",
        uiTemplate: "5-stage invoice lifecycle pipeline",
      },
  
      // ─────────────────────────────────────────────────────────────────────────
      // AUTOMATION & DUE DATE
      // ─────────────────────────────────────────────────────────────────────────
      {
        featureSlug: "workflow-automation",
        displayName: "Workflow Automation",
        featureType: "boolean",
        description: "Trigger automated CRM workflows on invoice creation and outstanding balance sync",
        uiTemplate: "Automated workflows on invoice events",
      },
      {
        featureSlug: "due-date-automation",
        displayName: "Due Date Automation",
        featureType: "boolean",
        description: "Automatically move deals to Due Soon or Overdue stage and send reminders when invoice due dates arrive",
        uiTemplate: "Due date reminders & stage automation",
      },
  
      // ─────────────────────────────────────────────────────────────────────────
      // LOGGING & AUDIT
      // ─────────────────────────────────────────────────────────────────────────
      {
        featureSlug: "sync-history",
        displayName: "Sync History Log",
        featureType: "boolean",
        description: "Full audit trail of all sync events with timestamps, entity type, record ID, and error details",
        uiTemplate: "Sync history & audit log",
      },
      {
        featureSlug: "error-logging",
        displayName: "Error Logging & Notifications",
        featureType: "boolean",
        description: "Log all failed sync operations and notify admin on consecutive failures",
        uiTemplate: "Error logging with admin alerts",
      },
      {
        featureSlug: "manual-trigger",
        displayName: "Manual Sync Trigger",
        featureType: "boolean",
        description: "Manually trigger outstanding or ledger sync on demand from dashboard or tray menu",
        uiTemplate: "On-demand manual sync trigger",
      },
  
      // ─────────────────────────────────────────────────────────────────────────
      // SUPPORT
      // ─────────────────────────────────────────────────────────────────────────
      {
        featureSlug: "email-support",
        displayName: "Email Support",
        featureType: "boolean",
        description: "Customer support via email",
        uiTemplate: "Email support",
      },
      {
        featureSlug: "priority-support",
        displayName: "Priority Support",
        featureType: "boolean",
        description: "Priority support with faster response times for higher-tier plans",
        uiTemplate: "Priority support",
      },
    ],
  },


  //test regitry for - 69735791d5d608e355dbab1a
  {
    productId: "69735791d5d608e355dbab1a",
    productName: "testdip",
    features: [

      // --------------------
      // LIMITS
      // --------------------
      {
        featureSlug: "user-limit",
        displayName: "Users",
        featureType: "limit",
        unit: "users",
        description: "Maximum number of sales users allowed",
        uiTemplate: "Includes {value} users",
      },
      {
        featureSlug: "call-log-limit",
        displayName: "Call Logs",
        featureType: "limit",
        unit: "calls",
        description: "Maximum call logs stored per month",
        uiTemplate: "Up to {value} call logs per month",
      },

      // --------------------
      // CALL LOG MANAGEMENT
      // --------------------
      {
        featureSlug: "call-log-capture",
        displayName: "Automatic Call Logging",
        featureType: "boolean",
        description: "Automatically capture call details from device",
        uiTemplate: "Automatic call logging",
      },
      {
        featureSlug: "call-direction-tracking",
        displayName: "Call Direction Tracking",
        featureType: "boolean",
        description: "Track incoming, outgoing and missed calls",
        uiTemplate: "Incoming, outgoing & missed call tracking",
      },
      {
        featureSlug: "call-duration-tracking",
        displayName: "Call Duration Tracking",
        featureType: "boolean",
        description: "Track call duration and timestamps",
        uiTemplate: "Call duration & timestamp tracking",
      },
      {
        featureSlug: "sim-tracking",
        displayName: "SIM Tracking",
        featureType: "boolean",
        description: "Track SIM used for each call",
        uiTemplate: "SIM-wise call tracking",
      },

      // --------------------
      // BITRIX24 CRM INTEGRATION
      // --------------------
      {
        featureSlug: "bitrix-lead-sync",
        displayName: "Bitrix24 Lead Sync",
        featureType: "boolean",
        description: "Automatic creation and update of leads in Bitrix24",
        uiTemplate: "Bitrix24 lead synchronization",
      },
      {
        featureSlug: "bitrix-timeline-logging",
        displayName: "Call Timeline Logging",
        featureType: "boolean",
        description: "Log call activity on Bitrix24 lead timeline",
        uiTemplate: "Call activity logged in Bitrix24 timeline",
      },
      {
        featureSlug: "bitrix-webhooks",
        displayName: "Webhook Integration",
        featureType: "boolean",
        description: "Webhook-based real-time CRM sync",
        uiTemplate: "Webhook-based CRM integration",
      },

      // --------------------
      // ANALYTICS & REPORTING
      // --------------------
      {
        featureSlug: "basic-analytics",
        displayName: "Basic Analytics",
        featureType: "boolean",
        description: "View basic call statistics",
        uiTemplate: "Basic call analytics",
      },
      {
        featureSlug: "advanced-analytics",
        displayName: "Advanced Analytics",
        featureType: "boolean",
        description: "Advanced analytics and performance insights",
        uiTemplate: "Advanced call analytics & insights",
      },
      {
        featureSlug: "missed-call-reports",
        displayName: "Missed Call Reports",
        featureType: "boolean",
        description: "Reports for missed calls",
        uiTemplate: "Missed call analytics",
      },
      {
        featureSlug: "user-performance-reports",
        displayName: "User Performance",
        featureType: "boolean",
        description: "Performance reports per sales user",
        uiTemplate: "Per-user performance analytics",
      },

      // --------------------
      // WEB DASHBOARD
      // --------------------
      {
        featureSlug: "admin-dashboard",
        displayName: "Admin Dashboard",
        featureType: "boolean",
        description: "Web dashboard for admins and managers",
        uiTemplate: "Admin & manager web dashboard",
      },
      {
        featureSlug: "role-based-dashboard",
        displayName: "Role-Based Access",
        featureType: "boolean",
        description: "Different dashboards for admin, manager and owner",
        uiTemplate: "Role-based dashboards",
      },

      // --------------------
      // MOBILE APPLICATION
      // --------------------
      {
        featureSlug: "android-app",
        displayName: "Android App",
        featureType: "boolean",
        description: "Flutter-based Android application",
        uiTemplate: "Android mobile app",
      },
      {
        featureSlug: "real-time-sync",
        displayName: "Real-Time Sync",
        featureType: "boolean",
        description: "Real-time sync with backend and CRM",
        uiTemplate: "Real-time data synchronization",
      },

      // --------------------
      // ENTERPRISE
      // --------------------
      {
        featureSlug: "white-label",
        displayName: "White Label",
        featureType: "boolean",
        description: "Remove Callifo branding",
        uiTemplate: "White-label solution",
      },
      {
        featureSlug: "advanced-security",
        displayName: "Advanced Security",
        featureType: "boolean",
        description: "Enhanced security controls and audit logs",
        uiTemplate: "Advanced security features",
      },
      {
        featureSlug: "dedicated-support",
        displayName: "Dedicated Support",
        featureType: "boolean",
        description: "Priority enterprise support",
        uiTemplate: "Dedicated enterprise support",
      },
    ],
  }
];

export default featureRegistry;