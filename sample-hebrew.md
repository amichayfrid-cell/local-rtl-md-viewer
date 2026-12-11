# בדיקת מציג ה-Markdown המקומי

מסמך זה בודק את כל היכולות שחשובות לקבצים שנוצרים במהלך הפיתוח: עברית משולבת עם אנגלית (`RTL` + `LTR`), בלוקי קוד, טבלאות, התראות GitHub, תרשימי Mermaid ונוסחאות.

> [!NOTE]
> זוהי הערת מידע בסגנון GitHub. הקו הצבעוני צריך להופיע בצד **ימין** כשהטקסט בעברית.

> [!TIP]
> כל שינוי שתבצע בקובץ יופיע כאן אוטומטית בזכות ה-**Live Reload** (שים לב לנקודה הירוקה למעלה).

> [!WARNING]
> אזהרה חשובה: בלוקי קוד תמיד נשארים משמאל לימין (`LTR`) כדי שלא יתהפכו סוגריים.

## רשימות משולבות עברית ואנגלית

* תמיכה אוטומטית ב-`dir="auto"` לכל פסקה ופריט ברשימה.
* שילוב מונחים באנגלית כמו `server.mjs`, `localhost:4789` ו-`EventSource` בלי לשבור את הפיסוק!
* רשימת משימות:
  - [x] שרת Node.js קליל ללא תלויות
  - [x] תמיכה מלאה בעברית ו-RTL
  - [x] אינטגרציה לקליק ימני ב-Windows

## English Section (Auto LTR)

This paragraph is in English, so the viewer should automatically align it **left-to-right**, even though the rest of the document is in Hebrew!

1. First English item with `inlineCode()`.
2. Second English item.

## טבלה לדוגמה

| יכולת | סטטוס | הערות |
| --- | --- | --- |
| עברית / RTL חכם | פעיל | זיהוי אוטומטי + כפתור החלפה |
| Mermaid | פעיל | מסתנכרן עם מצב כהה/בהיר |
| Live Reload | פעיל | מבוסס SSE (`fs.watch`) |

## בלוק קוד (תמיד LTR)

```javascript
export function greet(name) {
  const msg = `Hello, ${name}!`;
  console.log(msg);
  return msg;
}
```

## תרשים Mermaid

```mermaid
flowchart LR
    A["דאבל-קליק / קליק ימני על .md"] --> B["open-md.vbs (שקט)"]
    B --> C{"שרת 4789 פעיל?"}
    C -- לא --> D["מפעיל server.mjs ברקע"]
    C -- כן --> E["פותח בדפדפן עם Live Reload"]
    D --> E
```

## נוסחה מתמטית (KaTeX)

נוסחה בשורה: $E = mc^2$, ונוסחה ממורכזת:

$$
\sum_{i=1}^{n} i = \frac{n(n+1)}{2}
$$
