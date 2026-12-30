/**
 * Degree schemes published by UET departments: what a degree needs in all, and the courses in it. Only the ones checked
 * against the department's own document are here; everyone else types in their total.
 * City and Regional Planning: crp.uet.edu.pk/undergraduate-program (the outline up to session 2024, and the approved
 * scheme "effective from 2025 session onward"). Read in December 2026.
 */
export interface SchemeCourse { semester: number; code: string; title: string; credits: number }
export interface Scheme { department: string; from: number; to: number; credits: number; courses: SchemeCourse[] }

const list = (text: string): SchemeCourse[] => text.split(';').flatMap(line => { const [semester, ...cs] = line.trim().split('|'); return cs.map(c => { const [code, title, credits] = c.split('~'); return { semester: +semester, code, title, credits: +credits }; }); });

export const SCHEMES: Scheme[] = [
  { department: 'CRP', from: 2021, to: 2024, credits: 140, courses: list(`
    1|CRP-101~Introduction to City and Regional Planning~3|CRP-102~Technical Drawing~2|HU-001~Functional English~3|CRP-103~Computer Aided Design and Modeling~2|CE-101~Elementary Surveying~4|MA-114~Applied Mathematics~3;
    2|CRP-104~Mapping and Remote Sensing~3|CRP-105~History of Urban Planning~2|CRP-106~Transportation Engineering~3|IS-101~Islamic and Pakistan Studies-I~3|MA-141~Applied Statistics~3|CY-131~Environmental Chemistry I / Applied Physics*~3|QT-101~Translation of The Holy Quran - 1~1;
    3|CRP-201~Environmental Planning and Management~4|CRP-202~Architectural Design~3|CRP-203~Applied Geography~2|CRP-204~Information Technology and Database Management~3|HU-200~Technical Report Writing~3|CRP-205~Development Economics~2|PID-207~Workshop Practice (Model Making)~1;
    4|CRP-206~Sociology~2|CRP-207~Housing and Urban Development~3|CRP-208~Transportation Planning~3|CRP-209~Introduction to GIS~2|IS-201~Islamic and Pakistan Studies-II~3|HU-111~Communication Skills~1|CRP-210~Planning Surveys~3|QT-201~Translation of The Holy Quran - 2~1;
    5|EnE-308~Environmental Engineering~4|CRP-304~Planning Law~3|CRP-305~Urban Regeneration and Conservation~3|CRP-306~Planning of New Towns~4|CRP-307~GIS Analysis and Applications~2|CRP-308~Climate Change Adaptation and Disaster Management~2;
    6|CRP-309~Research Methods~3|CRP-310~Industrial Estate Planning and Design~2|CRP-311~Landscape Design~2|CE-301~Building Construction Technology~3|CRP-313~Urban Design~3|CRP-314~Active Citizenship and Development Planning~2|QT-301~Translation of The Holy Quran - 3~1;
    7|CRP-401~Master Planning - I~4|MGT-402~Finance Planning and Management~3|CRP-403~Project Planning and Management~2|CRP-404~Professional Planning Practice~3|CRP-405~Rural Development Planning~2|CRP-406~Project-I~3;
    8|CRP-407~Project-II~3|CRP-408~Master Planning - II~3|CRP-409~Estate Management~2|CRP-410~Land use and Building Control~3|CRP-411~Regional Planning~3|MGT-413~Entrepreneurship~3|QT-401~Translation of The Holy Quran - 4~1`) },
  { department: 'CRP', from: 2025, to: 2099, credits: 144, courses: list(`
    1|CRP-101~Introduction to City and Regional Planning~2|CRP-102~Technical Drawing~2|HU-111~Communication Skills~3|CRP-103~Computer Aided Design and Modeling~2|CE-101~Elementary Surveying~4|MA-114~Applied Mathematics~3|MGT-105~Introduction to Economics~2|HU-003~International Language~0;
    2|CRP-104~Mapping and Remote Sensing~3|CRP-105~History of Urban Planning~2|CRP-106~Transportation Engineering~3|IS-104~Islamic Studies/Ethics~2|MA-153~Statistics for Data Science-I~3|CY-131~Environmental Chemistry I~3|IS-109~Fehm-e-Quran-I / Social Ethics-I~2;
    3|CRP-201~Environmental Planning and Management~3|Arch-240~Architectural Design~3|CRP-203~Applied Geography~2|CRP-204~Information Technology and Database Management~3|HU-221~Technical Writing and Presentation Skills~3|MA-258~Statistics for Data Science-II~3|PID-207~Workshop Practice (Model Making)~1;
    4|CRP-206~Sociology~2|CRP-207~A Housing and Built Environment~3|CRP-208~Transportation Planning~3|CRP-209~Introduction to GIS~2|HU-201~Functional English~3|CRP-210~Planning Surveys~3|IS-209~Fehm-e-Quran-II / Social Ethics-II~2;
    5|EnE-308~Environmental Engineering~4|CRP-304~Planning Law~2|CRP-313~A Urban Design~3|CRP-311~A Landscape Design~2|CRP-307~GIS Analysis and Applications~2|CRP-308~Climate Change Adaptation and Disaster Management~2|CRP-315~Smart Cities~3;
    6|CRP-309~Research Methods~3|CRP-310~Industrial Estate Planning and Design~2|CE-301~Building Construction and Technology~3|CRP-305~Urban Renewal~3|CRP-306~Planning of New Cities~3|CRP-316~Community Health and Safety~2|CRP-314~Active Citizenship and Development Planning~2;
    7|CRP-401~Master Planning - I~3|MGT-457~Finance Planning and Management~3|CRP-403~Project Planning and Management~2|IS-203~Ideology & Constitution of Pakistan~2|CRP-405~A Rural Development Planning~3|CRP-409~A Estate Management~2|CRP-498~Project-I~3;
    8|CRP-499~Project-II~3|CRP-408~A Master Planning - II~3|CRP-404~A Professional Planning Practice~2|MGT-318~Entrepreneurship and Management~2|IS-111~Pakistan Studies~2|CRP-411~Regional Planning~3|CRP-410~Land use and Building Control~3`) }
];
export const schemeFor = (rollNo: string): Scheme | null => {
  const m = rollNo.match(/^(20\d\d)-([A-Z]{1,6})\b/i);
  return (m && SCHEMES.find(s => s.department === m[2].toUpperCase() && +m[1] >= s.from && +m[1] <= s.to)) || null;
};
