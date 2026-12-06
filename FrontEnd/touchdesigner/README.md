# เชื่อม Supabase กับ TouchDesigner

TouchDesigner อ่าน event จาก Supabase Edge Function โดยตรง จึงไม่ต้องเปิด local bridge และไม่รับข้อมูลชื่อ อายุ อาชีพ หรือคำตอบรายข้อ

## ติดตั้งในโปรเจกต์ TouchDesigner

`FrontEnd/.env.touchdesigner.local` บนเครื่องจัดแสดงต้องมี `SUPABASE_QUIZ_API_URL` และ `TOUCHDESIGNER_API_KEY` ที่ตรงกับ secret บน Supabase เก็บไฟล์นี้ไว้บนเครื่องเท่านั้น

บนเครื่องนี้สามารถลาก [BloomscapeFeed.tox](../../artifacts/BloomscapeFeed.tox) เข้า Network Editor ได้เลย หากย้ายโปรเจกต์ไปเครื่องอื่น ให้ติดตั้งด้วยสคริปต์ด้านล่างจากโฟลเดอร์โปรเจกต์บนเครื่องนั้น หรือกำหนดสองตัวแปรข้างต้นใน environment ของ TouchDesigner

เปิด Textport ของโปรเจกต์ TouchDesigner แล้วรันคำสั่งนี้ โดยเปลี่ยน path ให้ตรงกับเครื่องที่ใช้งาน

```python
import runpy; runpy.run_path('/Users/pichch1i/FlowerWeb/FrontEnd/touchdesigner/setup_touchdesigner.py', init_globals={'op': op})
```

สคริปต์สร้าง `/project1/bloomscape_feed` ถ้าโปรเจกต์ใช้ COMP อื่น ให้ระบุ path ผ่าน `BLOOMSCAPE_PARENT` ใน `init_globals` เมื่อ timeline เล่นอยู่ ระบบจะเช็กผลประมาณทุก 1.5 วินาที เริ่มจากผลล่าสุดที่มีอยู่และอ่านผลถัดไปตามลำดับ

เปิด `flower_result` เพื่อตรวจว่าได้รับผล จากนั้นต่อภาพทั้งห้าเข้า `flower_switch` ตามลำดับด้านล่างและใช้เอาต์พุตของ Base COMP ในฉาก หากต้องการเรียกเอฟเฟกต์ต่ออีเวนต์ ให้เพิ่ม Text DAT ชื่อ `flower_event_handler` ใน Base COMP และสร้างฟังก์ชัน `onFlowerEvent(event)` ข้างใน สามารถใช้ `event['eventType'] == 'result'` เพื่อเริ่มเอฟเฟกต์เฉพาะเมื่อมีผลใหม่

## API

ตัวรับส่ง `GET` ไปยัง URL ด้านล่าง พร้อม header `x-touchdesigner-key` และเติม `after` หลังได้รับ cursor

```text
https://vdiqmjjhowzhhfldjcts.supabase.co/functions/v1/quiz-api?action=events
```

ใช้ `action=touchdesigner-info` เพื่อตรวจ schema โดยไม่ต้องใช้ key ตัวรับรองรับ event `result` และ `nickname_updated`

## การจับคู่ภาพ

| visualIndex | flowerId | ดอกไม้ | Emotion |
|---:|---|---|---|
| 0 | `sunflower` | ดอกทานตะวัน | Hope |
| 1 | `peach_rose` | กุหลาบสีพีช | Anxiety |
| 2 | `daisy` | ดอกเดซี | Serenity |
| 3 | `striped_carnation` | คาร์เนชั่นลายริ้ว | Sadness |
| 4 | `globe_thistle` | โกลบ ธีสเซิล | Frustration |

ใช้ค่า `displayName` กับ Text TOP ได้ทันที ระบบจะใช้ชื่อเล่นเมื่อมี และใช้ชื่อดอกไม้เมื่อยังไม่ได้ตั้งชื่อ

## ข้อจำกัด

- API ส่งสูงสุด 50 events ต่อ request
- ถ้า `hasMore` เป็น true callback รอบถัดไปจะอ่านต่อจาก cursor เดิม
- แนะนำ Timer 0.5–2 วินาทีตามจำนวนผู้เล่น
