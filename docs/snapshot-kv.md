# نسخة القراءة في KV

نسخة القراءة العامة محفوظة في Cloudflare KV (namespace `SAL_SNAPSHOT`): المفتاح الحالي `catalogue` (فهرس يشير إلى الأجزاء `catalogue:0`، `catalogue:1`… عند تجاوز 8 ميجا للجزء)، والنسخة السابقة تحت بادئة `catalogue_prev` بالشكل نفسه، ويتحقق الـWorker من النسخة كل 60 ثانية في الذاكرة.
