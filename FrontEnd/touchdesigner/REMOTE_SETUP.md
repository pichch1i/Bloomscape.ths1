# Bloomscape.ths1 สำหรับเครื่อง TouchDesigner

1. แตก ZIP และเปิดโปรเจกต์ TouchDesigner บนเครื่องปลายทาง หากเป็นโปรเจกต์ใหม่ ให้บันทึกไฟล์ `.toe` ก่อน
2. คัดลอก `.env.touchdesigner.example` ไปไว้โฟลเดอร์เดียวกับไฟล์ `.toe` แล้วตั้งชื่อสำเนาเป็น `.env.touchdesigner.local` (ระวัง Windows เติม `.txt` ต่อท้าย)
3. เปิดไฟล์นั้นและแทนค่า `TOUCHDESIGNER_API_KEY` ด้วยคีย์ของ feed ที่ผู้ดูแล Supabase ส่งให้ผ่านช่องทางส่วนตัว เก็บ URL ตามตัวอย่าง
4. ลาก `BloomscapeFeed.tox` เข้า Network Editor และเปิดให้ timeline เล่นอยู่ เปิด `flower_result` ภายในคอมโพเนนต์ ผลล่าสุดควรปรากฏเมื่อเชื่อมต่อสำเร็จ
5. ต่อภาพเข้าช่อง 0 ทานตะวัน, 1 กุหลาบพีช, 2 เดซี, 3 คาร์เนชั่นลายริ้ว, 4 โกลบธีสเซิล ของ `flower_switch` แล้วใช้เอาต์พุตคอมโพเนนต์ในฉาก

เครื่อง TouchDesigner ต้องออกอินเทอร์เน็ตผ่าน HTTPS ไปยัง Supabase ได้ ผู้เล่นเปิดเว็บ Bloomscape.ths1 ตามปกติ และเครื่อง TouchDesigner จะอ่านผลใหม่ประมาณทุก 1.5 วินาที

ถ้าต้องการเรียกเอฟเฟกต์ทุกครั้งที่ผู้เล่นจบ ให้เพิ่ม Text DAT ชื่อ `flower_event_handler` **ภายในคอมโพเนนต์** แล้วใส่ฟังก์ชัน `onFlowerEvent(event)` ตรวจ `event['eventType'] == 'result'` ในฟังก์ชันก่อนสั่งเอฟเฟกต์ 

หากตารางว่าง ให้ตรวจ path ของไฟล์ตั้งค่า, สถานะ Play ของ timeline และข้อความใน Textport หากเห็น HTTP 401 ให้ตรวจว่าคีย์ตรงกับ `TOUCHDESIGNER_API_KEY` ของโปรเจกต์ Supabase
