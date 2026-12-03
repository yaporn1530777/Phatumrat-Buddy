export type AppLang = 'th' | 'en';

export const LANG_STORAGE_KEY = 'phatumrat_lang_v1';

export function getInitialLang(): AppLang {
  if (typeof window === 'undefined') return 'th';
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    return saved === 'en' ? 'en' : 'th';
  } catch {
    return 'th';
  }
}

export const TRANSLATIONS = {
  th: {
    brand: 'Phatumrat Buddy',
    a11yShortOn: 'ตัวใหญ่: เปิด',
    a11yShortOff: 'ตัวอักษรใหญ่',
    a11yLongOn: 'โหมดตัวอักษรใหญ่: เปิดอยู่',
    a11yLongOff: 'ตัวอักษรใหญ่ / ผู้สูงอายุ',
    a11ySpoken: 'เปิดโหมดผู้สูงอายุและผู้พิการ ขนาดตัวอักษรใหญ่พิเศษแล้ว',
    loadingAuth: 'กำลังตรวจสอบสถานะการเข้าสู่ระบบ...',
    login: {
      districtLabel: 'ที่ทำการปกครองอำเภอปทุมรัตต์ · จ.ร้อยเอ็ด',
      title: 'เข้าสู่ระบบเพื่อใช้งานบริการอำเภอปทุมรัตต์',
      subtitle: 'ยืนยันตัวตนด้วยบัญชี Google เพื่อบันทึกคิวและติดตามคำขอของคุณ',
      signingIn: 'กำลังเข้าสู่ระบบ...',
      googleBtn: 'เข้าสู่ระบบด้วย Google',
      pdpaHint: 'หลังเข้าสู่ระบบจะมีขั้นตอนอ่านนโยบายความเป็นส่วนตัว (PDPA) ก่อนเข้าใช้งาน',
      hours: 'จ.–ศ. 08:30–16:30 น.',
      phoneLabel: 'โทร. 0-4358-7170',
      errorPrefix: 'ไม่สามารถเข้าสู่ระบบได้:',
      footer: 'Phatumrat Buddy · อ.ปทุมรัตต์ จ.ร้อยเอ็ด 45190',
    },
    pdpa: {
      signOut: 'ออกจากระบบ',
      stepPrefix: 'เข้าสู่ระบบสำเร็จ · กรุณาอ่านนโยบายความเป็นส่วนตัว (PDPA) ก่อนเข้าสู่หน้าหลัก',
      accountPrefix: 'บัญชี',
      title: 'นโยบายความเป็นส่วนตัว (Privacy Notice)',
      introPre:
        'ที่ทำการปกครองอำเภอปทุมรัตต์ จังหวัดร้อยเอ็ด ให้ความสำคัญกับการคุ้มครองข้อมูลส่วนบุคคลของประชาชนผู้ขอรับบริการผ่านระบบ',
      introPost: 'โปรดอ่านและให้ความยินยอมก่อนเข้าสู่หน้าหลักเพื่อใช้งานบริการ',
      sec1Title: '1. ข้อมูลส่วนบุคคลที่เก็บรวบรวม',
      sec1Body:
        'ชื่อ-นามสกุล อีเมลจากบัญชี Google เบอร์โทรศัพท์ติดต่อ ที่อยู่ พิกัดสถานที่ (เฉพาะเมื่อท่านกดแนบพิกัด GPS) รวมถึงรูปถ่ายเอกสารหรือรายละเอียดคำขอที่ท่านยื่นผ่านระบบ',
      sec2Title: '2. วัตถุประสงค์ในการใช้ข้อมูล',
      sec2Body:
        'เพื่อยืนยันตัวตน จองคิวงานทะเบียนและบัตรฯ ดำเนินการคำขอทั้ง 5 กลุ่มงาน แจ้งเตือนวันหมดอายุเอกสารล่วงหน้า 60 วัน และนัดหน่วยบริการเคลื่อนที่ถึงบ้าน',
      sec3Title: '3. การคุ้มครองข้อมูลและการแจ้งเบาะแส',
      sec3Body:
        'ข้อมูลคำขอของท่านเข้าถึงได้เฉพาะตัวท่านและเจ้าหน้าที่ที่ได้รับมอบหมายเท่านั้น สำหรับการแจ้งเบาะแสยาเสพติดและอาชญากรรม ระบบจะไม่บันทึกชื่อหรืออีเมลของท่านลงในแฟ้มเบาะแส',
      sec4Title: '4. สิทธิของเจ้าของข้อมูลและช่องทางติดต่อ',
      sec4Body:
        'ท่านมีสิทธิขอเข้าถึง แก้ไข หรือขอลบข้อมูลส่วนบุคคลได้ตามกฎหมาย ติดต่อที่ทำการปกครองอำเภอปทุมรัตต์ บ้านตลาด หมู่ที่ 12 ต.บัวแดง อ.ปทุมรัตต์ จ.ร้อยเอ็ด 45190 โทร.',
      consentLabel:
        'ข้าพเจ้าได้อ่านและเข้าใจนโยบายความเป็นส่วนตัว (PDPA) ของที่ทำการปกครองอำเภอปทุมรัตต์แล้ว และยินยอมให้เก็บรวบรวม ใช้ และเปิดเผยข้อมูลเท่าที่จำเป็นเพื่อการให้บริการราชการตามวัตถุประสงค์ข้างต้น',
      consentHint: 'การให้ความยินยอมนี้จำเป็นสำหรับการยืนยันตัวตนและบันทึกคิว/คำขอออนไลน์',
      acceptBtn: 'ยอมรับและเข้าสู่หน้าหลัก',
      footerLeft: 'Phatumrat Buddy · นโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA)',
      footerRight: 'ที่ทำการปกครองอำเภอปทุมรัตต์ จังหวัดร้อยเอ็ด',
    },
    nav: {
      home: 'หน้าหลัก',
      queue: 'จองคิวอัจฉริยะ',
      queueShort: 'จองคิว',
      divisions: 'บริการ 5 ฝ่าย',
      divisionsShort: '5 กลุ่มงาน',
      assistant: 'ผู้ช่วย AI',
      reminders: 'แจ้งเตือน & ผู้สูงอายุ',
      remindersShort: 'แจ้งเตือน',
      signInGoogle: 'เข้าสู่ระบบ Google',
      greeting: 'สวัสดี,',
      expiringPrefix: '· หมดอายุ',
      expiringUnit: 'รายการ',
      backOffice: 'ระบบหลังบ้าน',
      backToHome: 'กลับหน้าหลัก',
      back: 'ย้อนกลับ',
      queueBannerPrefix: 'คิว',
      viewQueue: 'ดูคิว',
      pdpaLink: 'นโยบายความเป็นส่วนตัว (PDPA)',
      footerLeft: 'Phatumrat Buddy · แพลตฟอร์มบริการประชาชนอำเภอปทุมรัตต์',
      footerRight: 'ศูนย์บริการเบ็ดเสร็จ ที่ว่าการอำเภอปทุมรัตต์ จังหวัดร้อยเอ็ด',
    },
    home: {
      districtName: 'อำเภอปทุมรัตต์ จ.ร้อยเอ็ด',
      hours: 'เปิด จ.-ศ. 08:30–16:30 น.',
      apps: {
        queue: 'จองคิวทำบัตร',
        ai: 'ผู้ช่วย AI',
        reg: 'ทะเบียน-บัตรฯ',
        lic: 'ใบอนุญาต',
        damrong: 'ศูนย์ดำรงธรรม',
        security: 'ปกครอง-มั่นคง',
        office: 'สำนักงานอำเภอ',
        staff: 'ผังบุคลากร',
        reminders: 'แจ้งเตือน/ถึงบ้าน',
        backoffice: 'ระบบหลังบ้าน',
      },
    },
  },
  en: {
    brand: 'Phatumrat Buddy',
    a11yShortOn: 'Large Text: ON',
    a11yShortOff: 'Large Text',
    a11yLongOn: 'Large Text Mode: ON',
    a11yLongOff: 'Large Text / Elderly',
    a11ySpoken: 'Elderly and accessibility large text mode enabled',
    loadingAuth: 'Checking sign-in status...',
    login: {
      districtLabel: 'Pathum Rat District Office · Roi Et',
      title: 'Sign in to Pathum Rat District Civic Services',
      subtitle: 'Verify your identity with Google to book queues, pre-check documents, and track requests.',
      signingIn: 'Signing in...',
      googleBtn: 'Sign in with Google',
      pdpaHint: 'After signing in, you will review and accept the PDPA Privacy Notice before entering.',
      hours: 'Mon–Fri 08:30–16:30',
      phoneLabel: 'Tel. 0-4358-7170',
      errorPrefix: 'Unable to sign in:',
      footer: 'Phatumrat Buddy · Pathum Rat, Roi Et 45190',
    },
    pdpa: {
      signOut: 'Sign Out',
      stepPrefix: 'Signed in · Please read the Privacy Notice (PDPA) before continuing',
      accountPrefix: 'Account',
      title: 'Privacy Notice (PDPA)',
      introPre:
        'Pathum Rat District Office, Roi Et Province values the protection of citizens’ personal data across the',
      introPost: 'platform. Please review and give consent before entering the main service portal.',
      sec1Title: '1. Personal Data Collected',
      sec1Body:
        'Full name, Google account email, contact phone number, address, GPS coordinates (only when attached), document photos, and request details submitted through the system.',
      sec2Title: '2. Purpose of Processing',
      sec2Body:
        'To verify identity, reserve registration & ID queues, process requests across all 5 divisions, send 60-day expiry alerts, and dispatch home-bound mobile units.',
      sec3Title: '3. Data Protection & Anonymous Tips',
      sec3Body:
        'Your request records are accessible only to you and authorized district officers. For narcotics and crime tips, your name and email are never recorded.',
      sec4Title: '4. Data Subject Rights & Contact',
      sec4Body:
        'You have the right to access, correct, or request deletion of your personal data. Contact Pathum Rat District Office, Moo 12, Bua Daeng, Roi Et 45190, Tel.',
      consentLabel:
        'I have read and understood the Privacy Notice (PDPA) of Pathum Rat District Office and consent to the collection and use of my personal data strictly for the public service purposes stated above.',
      consentHint: 'Your consent is required to verify your account and save online queues or requests.',
      acceptBtn: 'Accept & Continue to Home',
      footerLeft: 'Phatumrat Buddy · Personal Data Protection Policy (PDPA)',
      footerRight: 'Pathum Rat District Office, Roi Et',
    },
    nav: {
      home: 'Home',
      queue: 'Smart Queue',
      queueShort: 'Queue',
      divisions: '5 Divisions',
      divisionsShort: '5 Units',
      assistant: 'AI Assistant',
      reminders: 'Alerts & Home Care',
      remindersShort: 'Alerts',
      signInGoogle: 'Sign in with Google',
      greeting: 'Hello,',
      expiringPrefix: '· Expiring',
      expiringUnit: 'items',
      backOffice: 'Back-Office',
      backToHome: 'Back Home',
      back: 'Back',
      queueBannerPrefix: 'Queue',
      viewQueue: 'View',
      pdpaLink: 'Privacy Notice (PDPA)',
      footerLeft: 'Phatumrat Buddy · Pathum Rat Civic Services Portal',
      footerRight: 'One-Stop Service Center, Pathum Rat District Office, Roi Et',
    },
    home: {
      districtName: 'Pathum Rat District, Roi Et',
      hours: 'Open Mon–Fri 08:30–16:30',
      apps: {
        queue: 'Book Queue',
        ai: 'AI Assistant',
        reg: 'Civil Reg & ID',
        lic: 'Permits',
        damrong: 'Damrongdhama',
        security: 'Local & Safety',
        office: 'District Office',
        staff: 'Org Chart',
        reminders: 'Alerts / Mobile',
        backoffice: 'Back-Office',
      },
    },
  },
} as const;
