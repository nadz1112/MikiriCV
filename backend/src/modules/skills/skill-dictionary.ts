import { normalizeForSearch } from '../../common/utils/normalize-for-search.js';

const entries: Array<[string, string[]]> = [
  // IT / Software / Data / QA
  ['JavaScript', ['javascript', 'js']],
  ['TypeScript', ['typescript', 'ts']],
  ['Python', ['python']],
  ['Java', ['java']],
  ['C#', ['c#', 'csharp']],
  ['C++', ['c++']],
  ['C', ['language c', 'ngôn ngữ c', 'c/c++']],
  ['Go', ['golang', 'go lang']],
  ['PHP', ['php']],
  ['Ruby', ['ruby']],
  ['Kotlin', ['kotlin']],
  ['Swift', ['swift']],
  ['Rust', ['rust']],
  ['Dart', ['dart']],
  ['Scala', ['scala']],
  ['R', ['r language', 'rstudio', 'ngôn ngữ r']],
  ['Elixir', ['elixir']],
  ['Clojure', ['clojure']],
  ['React', ['react', 'reactjs']],
  ['React Native', ['react native']],
  ['Flutter', ['flutter']],
  ['Angular', ['angular']],
  ['Vue.js', ['vue', 'vuejs']],
  ['Next.js', ['next.js', 'nextjs']],
  ['Nuxt.js', ['nuxt', 'nuxt.js']],
  ['Svelte', ['svelte']],
  ['HTML', ['html', 'html5']],
  ['CSS', ['css', 'css3']],
  ['Tailwind CSS', ['tailwind', 'tailwindcss']],
  ['Bootstrap', ['bootstrap']],
  ['Sass', ['sass', 'scss']],
  ['Node.js', ['node.js', 'nodejs', 'node js']],
  ['Express.js', ['express', 'expressjs']],
  ['NestJS', ['nestjs', 'nest.js']],
  ['Django', ['django']],
  ['Flask', ['flask']],
  ['FastAPI', ['fastapi']],
  ['Spring Boot', ['spring boot']],
  ['ASP.NET', ['asp.net', 'dotnet', '.net']],
  ['Laravel', ['laravel']],
  ['Ruby on Rails', ['rails', 'ruby on rails']],
  ['SQL', ['sql']],
  ['PostgreSQL', ['postgresql', 'postgres']],
  ['MySQL', ['mysql']],
  ['MongoDB', ['mongodb', 'mongo']],
  ['Redis', ['redis']],
  ['SQLite', ['sqlite']],
  ['Oracle', ['oracle database']],
  ['Microsoft SQL Server', ['sql server', 'mssql']],
  ['Elasticsearch', ['elasticsearch']],
  ['DynamoDB', ['dynamodb']],
  ['Firebase', ['firebase']],
  ['Docker', ['docker']],
  ['Kubernetes', ['kubernetes', 'k8s']],
  ['AWS', ['aws', 'amazon web services']],
  ['Azure', ['azure', 'microsoft azure']],
  ['Google Cloud', ['gcp', 'google cloud']],
  ['Terraform', ['terraform']],
  ['Jenkins', ['jenkins']],
  ['GitHub Actions', ['github actions']],
  ['Git', ['git', 'github', 'gitlab']],
  ['Linux', ['linux']],
  ['GraphQL', ['graphql']],
  ['REST API', ['rest api', 'restful api']],
  ['gRPC', ['grpc']],
  ['Microservices', ['microservices']],
  ['RabbitMQ', ['rabbitmq']],
  ['Apache Kafka', ['kafka', 'apache kafka']],
  ['Nginx', ['nginx']],
  ['Jest', ['jest']],
  ['Vitest', ['vitest']],
  ['Cypress', ['cypress']],
  ['Playwright', ['playwright']],
  ['Manual Testing', ['manual testing', 'manual qa', 'kiểm thử thủ công']],
  ['Automation Testing', ['automation testing', 'test automation', 'kiểm thử tự động']],
  ['Selenium', ['selenium']],
  ['Postman', ['postman']],
  ['Pandas', ['pandas']],
  ['TensorFlow', ['tensorflow']],
  ['PyTorch', ['pytorch']],
  ['Machine Learning', ['machine learning']],
  ['Data Analysis', ['data analysis', 'data analytics', 'phân tích dữ liệu']],
  ['Power BI', ['power bi', 'powerbi']],
  ['Tableau', ['tableau']],
  ['UI/UX Design', ['ui/ux', 'ui ux', 'ui/ux design', 'thiết kế ui/ux']],
  ['Figma', ['figma']],
  ['Jira', ['jira']],
  ['Scrum / Agile', ['scrum', 'agile', 'scrum / agile', 'agile/scrum']],
  ['SAP', ['sap', 'sap erp']],
  ['ERP', ['erp', 'hệ thống erp']],

  // Kế toán / Tài chính / Ngân hàng
  ['Kế toán tổng hợp', ['kế toán tổng hợp', 'general accountant', 'general accounting']],
  ['Kế toán thuế', ['kế toán thuế', 'tax accounting', 'kê khai thuế', 'quyết toán thuế']],
  ['Kế toán công nợ', ['kế toán công nợ', 'ar/ap', 'quản lý công nợ', 'công nợ']],
  ['Kiểm toán', ['kiểm toán', 'kiểm toán nội bộ', 'audit', 'internal audit']],
  ['Báo cáo tài chính', ['báo cáo tài chính', 'lập báo cáo tài chính', 'financial reporting', 'financial statement']],
  ['Phân tích tài chính', ['phân tích tài chính', 'financial analysis', 'financial modeling']],
  ['MISA', ['misa', 'misa sme', 'misa amis', 'phần mềm misa']],
  ['FAST Accounting', ['fast accounting', 'phần mềm fast']],
  ['Bravo ERP', ['bravo', 'bravo erp', 'phần mềm bravo']],
  ['Hóa đơn điện tử', ['hóa đơn điện tử', 'e-invoice']],
  ['BHXH', ['bhxh', 'bảo hiểm xã hội']],
  ['Tín dụng', ['tín dụng', 'thẩm định tín dụng', 'credit analysis']],

  // Marketing / Truyền thông / Thương mại điện tử
  ['Digital Marketing', ['digital marketing', 'marketing số']],
  ['Content Marketing', ['content marketing', 'viết content', 'sáng tạo nội dung', 'copywriting']],
  ['SEO', ['seo', 'tối ưu hóa công cụ tìm kiếm']],
  ['SEM', ['sem', 'search engine marketing']],
  ['Google Ads', ['google ads', 'google adwords']],
  ['Facebook Ads', ['facebook ads', 'meta ads', 'fb ads']],
  ['TikTok Ads', ['tiktok ads']],
  ['Social Media', ['social media', 'quản trị fanpage', 'truyền thông mạng xã hội']],
  ['Google Analytics', ['google analytics', 'ga4']],
  ['Email Marketing', ['email marketing']],
  ['Brand Marketing', ['brand marketing', 'quản trị thương hiệu']],
  ['Trade Marketing', ['trade marketing']],
  ['Event Marketing', ['event marketing', 'tổ chức sự kiện']],
  ['Public Relations', ['public relations', 'quan hệ công chúng', 'truyền thông đối ngoại', 'pr']],
  ['Livestream', ['livestream', 'bán hàng livestream']],
  ['E-commerce', ['e-commerce', 'ecommerce', 'thương mại điện tử', 'sàn tmđt', 'shopee', 'lazada', 'tiktok shop']],

  // Kinh doanh / Bán hàng / Chăm sóc khách hàng
  ['B2B Sales', ['b2b sales', 'bán hàng b2b', 'kinh doanh b2b']],
  ['B2C Sales', ['b2c sales', 'bán hàng b2c']],
  ['Telesales', ['telesales', 'tư vấn qua điện thoại']],
  ['Chăm sóc khách hàng', ['chăm sóc khách hàng', 'cskh', 'customer service', 'customer care', 'customer support']],
  ['Phát triển kinh doanh', ['phát triển kinh doanh', 'business development', 'mở rộng thị trường']],
  ['CRM', ['crm', 'hubspot', 'salesforce']],
  ['Đàm phán', ['đàm phán', 'thương lượng', 'negotiation']],
  ['Tư vấn bán hàng', ['tư vấn bán hàng', 'bán hàng', 'sales']],
  ['Quản lý khách hàng', ['quản lý khách hàng', 'account management', 'key account']],

  // Nhân sự / Hành chính
  ['Tuyển dụng', ['tuyển dụng', 'tuyển dụng nhân sự', 'recruitment', 'talent acquisition']],
  ['C&B', ['c&b', 'compensation and benefits', 'lương thưởng', 'lương thưởng và phúc lợi', 'chế độ phúc lợi']],
  ['Quản trị nhân sự', ['quản trị nhân sự', 'nhân sự', 'human resources', 'hr management', 'hrm']],
  ['Đào tạo & Phát triển', ['đào tạo & phát triển', 'đào tạo nhân sự', 'l&d', 'training and development']],
  ['Luật Lao động', ['luật lao động', 'labor law']],
  ['Hành chính văn phòng', ['hành chính văn phòng', 'văn thư lưu trữ', 'hành chính', 'office administration']],
  ['Đánh giá KPI', ['đánh giá kpi', 'xây dựng kpi', 'kpi', 'okr']],

  // Thiết kế / Media / Kỹ thuật
  ['Adobe Photoshop', ['adobe photoshop', 'photoshop']],
  ['Adobe Illustrator', ['adobe illustrator', 'illustrator']],
  ['Adobe Premiere', ['adobe premiere', 'premiere pro', 'premiere']],
  ['Adobe After Effects', ['adobe after effects', 'after effects']],
  ['Adobe InDesign', ['adobe indesign', 'indesign']],
  ['Canva', ['canva']],
  ['CapCut', ['capcut']],
  ['AutoCAD', ['autocad']],
  ['Revit', ['revit']],
  ['SketchUp', ['sketchup']],
  ['3ds Max', ['3ds max', '3dsmax']],
  ['SolidWorks', ['solidworks']],
  ['Chụp ảnh', ['chụp ảnh', 'photography']],
  ['Dựng video', ['dựng video', 'chỉnh sửa video', 'video editing']],

  // Logistics / Chuỗi cung ứng / Sản xuất
  ['Xuất nhập khẩu', ['xuất nhập khẩu', 'xnk', 'import export']],
  ['Khai báo hải quan', ['khai báo hải quan', 'thủ tục hải quan', 'ecus', 'vnaccs', 'customs clearance']],
  ['Logistics', ['logistics', 'giao nhận vận tải']],
  ['Quản lý chuỗi cung ứng', ['quản lý chuỗi cung ứng', 'supply chain', 'supply chain management']],
  ['Quản lý kho', ['quản lý kho', 'warehouse management', 'kiểm kê kho', 'wms']],
  ['Thu mua', ['thu mua', 'mua hàng', 'procurement', 'purchasing']],
  ['Incoterms', ['incoterms']],
  ['Chứng từ xuất nhập khẩu', ['chứng từ xuất nhập khẩu', 'chứng từ xnk', 'bộ chứng từ', 'l/c']],
  ['Quản lý chất lượng', ['quản lý chất lượng', 'qa/qc', 'iso 9001', 'quality control']],

  // Pháp lý / Giáo dục / Dịch vụ
  ['Soạn thảo hợp đồng', ['soạn thảo hợp đồng', 'rà soát hợp đồng', 'contract drafting']],
  ['Tư vấn pháp lý', ['tư vấn pháp lý', 'pháp chế', 'legal compliance', 'pháp lý']],
  ['Giảng dạy', ['giảng dạy', 'đào tạo học viên', 'teaching']],
  ['Quản trị nhà hàng - khách sạn', ['quản trị nhà hàng - khách sạn', 'f&b', 'hospitality', 'lễ tân']],

  // Tin học văn phòng / Quản lý / Kỹ năng mềm / Ngoại ngữ
  ['Microsoft Excel', ['microsoft excel', 'ms excel', 'excel', 'pivot table', 'vlookup']],
  ['Microsoft Word', ['microsoft word', 'ms word', 'word']],
  ['Microsoft PowerPoint', ['microsoft powerpoint', 'ms powerpoint', 'powerpoint']],
  ['Microsoft Office', ['microsoft office', 'ms office', 'tin học văn phòng']],
  ['Google Workspace', ['google workspace', 'google sheets', 'google docs', 'google slides']],
  ['Quản lý dự án', ['quản lý dự án', 'project management']],
  ['Giao tiếp', ['giao tiếp', 'kỹ năng giao tiếp', 'communication', 'giao tiếp tiếng anh']],
  ['Làm việc nhóm', ['làm việc nhóm', 'phối hợp nhóm', 'teamwork']],
  ['Thuyết trình', ['thuyết trình', 'presentation']],
  ['Giải quyết vấn đề', ['giải quyết vấn đề', 'chủ động giải quyết vấn đề', 'problem solving']],
  ['Quản lý thời gian', ['quản lý thời gian', 'time management']],
  ['Tiếng Anh', ['tiếng anh', 'tiếng anh giao tiếp', 'english']],
  ['IELTS', ['ielts']],
  ['TOEIC', ['toeic']],
  ['Tiếng Nhật', ['tiếng nhật', 'jlpt', 'japanese']],
  ['Tiếng Trung', ['tiếng trung', 'hsk', 'chinese']],
  ['Tiếng Hàn', ['tiếng hàn', 'topik', 'korean']],
  ['Biên phiên dịch', ['biên phiên dịch', 'biên dịch', 'phiên dịch', 'translation']],
];

export class SkillNormalizer {
  private clean(val: string): string {
    return val.trim().toLowerCase().replace(/[._-]/g, ' ').replace(/\s+/g, ' ');
  }

  normalize(value: string): string | undefined {
    if (!value || typeof value !== 'string') return undefined;
    const normalized = this.clean(value);
    if (!normalized) return undefined;
    const normalizedSearch = normalizeForSearch(normalized);

    return entries.find(([label, aliases]) =>
      [label, ...aliases].some((term) => {
        const cleanedTerm = this.clean(term);
        return cleanedTerm === normalized || (normalizedSearch.length > 0 && normalizeForSearch(cleanedTerm) === normalizedSearch);
      }),
    )?.[0];
  }

  getAllCanonicalSkills(): string[] {
    return entries.map(([label]) => label).sort((a, b) => a.localeCompare(b, 'vi'));
  }

  detect(text: string): string[] {
    const lower = text.toLowerCase();
    const found = new Set<string>();
    for (const [label, aliases] of entries) {
      // Avoid 1-character false positives (e.g. "C" matching "C&B"/"C/O" or "R" matching "R&D")
      const candidateTerms = label.length === 1 ? aliases : [label, ...aliases];
      for (const alias of candidateTerms) {
        const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
        if (new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, 'iu').test(lower)) {
          found.add(label);
          break;
        }
      }
    }
    return [...found];
  }
}

export const skillNormalizer = new SkillNormalizer();
