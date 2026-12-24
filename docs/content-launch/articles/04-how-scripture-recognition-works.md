---
title: "How Trilorah finds scripture while the preacher speaks"
slug: "how-scripture-recognition-works"
audience: "Operators and church leaders evaluating sermon recognition"
question: "How do spoken references and quotations become scripture suggestions, and who controls projection?"
proposed_publication_date: "2026-03-13"
schedule_note: "Planning date requested for March–July 2026; not a publication record"
status: "draft — source reviewed; recorded recognition walkthrough and visuals pending"
reviewed_on: "2026-12-23"
task_ids: [speech.configure-language, speech.configure-engine, scripture.catch-and-project, scripture.recent-speech-search, scripture.phrase-topic-search, preacher.review-recognition]
---

# How Trilorah finds scripture while the preacher speaks

The preacher names a passage. The operator needs the right words on screen while the congregation is still turning to it.

Trilorah can help with the lookup. It listens to transcribed speech, looks for evidence of a Bible passage, and prepares a candidate. A named reference and a quoted passage give it different evidence, so they need different kinds of matching.

Finding a passage is separate from showing it. A recognized reference or quotation becomes a suggestion; the operator or paired remote must explicitly send that suggestion live.

You can [prepare offline speech](03-connect-a-microphone.md) before the service. When listening starts, Moonshine can use English Bible book names, the preacher’s enabled vocabulary and names from prepared notes or queued passages. Check a familiar reference with your preacher during rehearsal.

## Set the service language

In **Settings → Language**, choose the language your preacher speaks. Trilorah sets the speech language, Bible names, voice commands and song matching together. English references still work. Check the **Default Bible on the projector** and change it if your church uses another version. When you return to a language, Trilorah remembers your choices when they’re available.

For Spanish, French, Portuguese or Chinese services, Trilorah checks quotations against the local Bible for that language when it’s installed. It can still check English quotations if the preacher switches languages and those words come through in the transcript. Hindi has reference and command support. There’s no bundled Hindi Bible, so check which translation will appear.

## A reference gives Trilorah an address

“John chapter three, verse sixteen” supplies a book, chapter, and verse. Trilorah checks the reference against the Bible.

The verse number can come first. In the development build, try “Look at verse seven, Nahum chapter one” with online or offline speech. Check **Nahum 1:7** in Preview.

“Nahum verse seven” leaves three possibilities. Every chapter in Nahum has a verse seven. Trilorah waits for the chapter or enough of the reading to identify just one of those verses. “The Lord is good” alone is too short. If the preacher continues with “a strong hold in the day of trouble,” look for Nahum 1:7.

With Moonshine Small in English, a second listener checks for spoken references across all 66 books while the transcript is still forming. It runs offline with the same download. When both listeners agree, the suggestion can appear before the preacher finishes the sentence. Hearing “John” alone won’t put anything on the screen. Check the book and the numbers in Preview, especially when the preacher corrects a reference or adds a range.

Listen for what follows the number. In “verse three and four,” Trilorah waits for the end of the range. In “verse three and we’re reading,” it can offer verse three while the preacher continues.

Suppose the preacher says “Ezekiel 34, verse 23,” pauses, then adds “to verse 26.” If those are the next words within 12 seconds, the suggestion becomes Ezekiel 34:23–26. If you’ve already put verse 23 live, it stays there until you send the range. “Go to verse 26” asks for verse 26 on its own.

The last line of the transcript can change while the preacher speaks. You might see “his words” settle into “his word.” Some speech engines send several words together.

In the development build, offline Moonshine can use distinctive words from the live verse as hints during an English reading. The operator transcript can also correct a misheard word using the surrounding phrase. “All tins work together for good” can become “all things work together for good,” while “three tins of milk” stays as spoken. These display corrections can’t trigger a new suggestion or a voice command.

A misheard book name, unclear number, or unfinished sentence can leave the app with the wrong clue. Context checks help filter weak detections. They cannot guarantee that every reference will be caught, or that every mention of “John” means the Gospel.

A book can arrive before its numbers. Trilorah keeps an unfinished reference for up to 90 seconds so “Genesis chapter” can be followed by “32 verse 24 to 28.” An explicit new book replaces that context. For books with one chapter, “Jude 20” means Jude 1:20.

If it hears “Kings” without a clear first or second, it asks the operator to choose a book. Choose a reference to send it live, or dismiss the question. Check the transcript if the intended book is missing.

## A quotation gives it wording to match

Suppose your team has chosen NKJV for the screen and the preacher reads from NLT without naming the passage. If both versions are available locally, Trilorah can recognize the NLT wording and prepare the verse in NKJV. Some translations number verses differently, so check the words and the reference in preview before sending it live.

Trilorah can check English quotations against KJV, BSB, NKJV, NLT (1996), WEB, ASV and BBE, depending on what’s available on your computer. You can use the same English speech model for all seven. If the preacher says “gives” where a verse says “giveth,” the surrounding words can still identify the passage.

“Jesus answered and said unto him” occurs in several places. Trilorah waits for more of the quotation. If the preacher continues with “except a man be born again,” check John 3:3 in the preview. A few familiar words or a loose paraphrase may leave too many possibilities for a suggestion.

While scripture is live, Trilorah can still suggest a new reference, named passage or distinctive quotation. It holds back suggestions based only on a story or its meaning. Use **find reference** to look up an idea yourself.

If the preacher says “Lazarus, come forth,” look for John 11:43. If John 11:39–45 is already live or was just called, those words belong to the current reading. You can keep that passage in place.

A suggestion can cover one verse or a range. A story title alone can give you the opening verse. A range the preacher names keeps both ends.

## When the preacher describes a passage

Abraham giving a tenth comes up in both Genesis and Hebrews. Listen for the next detail. If the preacher goes back to the meeting with bread and wine, check Genesis 14:18. If the preacher explains how Levi paid through Abraham, check Hebrews 7:9–10.

In the development build, Trilorah checks English descriptions locally. It can use recent speech to follow a change of source or wait for a clearer clue. If the details point to a whole book or chapter, you may see **possible book** or **possible chapter**. Choose a chapter or select **browse verses** to open the list in **Verses**. Browsing leaves Preview and Live alone. Click a verse once to preview it.

## The operator checks the result

Caught passages have individual reference tabs. The latest catch becomes active; previously shown passages remain available there too. **+N** opens the extra tabs. Select a tab to preview it, or use its × to remove it from the list.

Read the caught reference and prepared text. Check the translation and how much of the passage is needed. Send it when the congregation should see it. Repeating a reference, or reading words wholly within the currently live passage, does not create another catch.

Look for the highlighted phrase on the catch card. It shows where the words match in your chosen translation. With KJV selected, “he gave us his only Son” can highlight **he gave his only begotten Son**. The congregation sees the usual verse styling.

The save icon keeps a local bookmark and adds the passage to the current service if it is not already queued. **Saved** opens the bookmarks. Removing a tab leaves its bookmark intact. Unsaving removes the bookmark; remove a queued service item separately in the run of show. Save the service as a .tri file to carry that queued passage with it.

If the candidate is wrong, leave it unshown. Look up a known reference, or search using a remembered phrase, person, event, or topic. **find reference** can also search recent speech, within its recent listening window.

Phrase-search results need care: selecting a result card sends that passage live. Read the result before choosing it. You can close the results without selecting anything.

## What this looks like during a sermon

Suppose the preacher says, “Let's turn to John chapter three, verse sixteen,” then begins reading. A candidate appears. The volunteer checks John 3:16 and the displayed translation, then sends it live.

Later, the preacher loosely recalls another passage. There is too little distinctive wording for a useful catch. The volunteer types what they remember into scripture search, reads the possible matches, and chooses a suitable result only after checking it.

Try both kinds of example with your own speaker and audio setup. Clear speech, a usable input and the wording of the quotation all affect the result.

## Follow a reading that is already live

**Auto advance** follows an already-live scripture. The last words of a verse can lead into a discussion, so the verse stays up. Trilorah listens for the opening of the next verse before moving on. If a range occupies several pages, it follows those pages before going beyond the range. It stops at the chapter’s end.

The arrows beside **Auto advance** move through pages. With voice commands on, “next verse” and “previous verse” follow the reading one verse at a time. If verses 15–17 share a page and the preacher is on 15, “next verse” brings up 16. “Previous verse” takes you back to 15.

With English voice commands enabled, “next” and “previous” also work on their own while scripture is live. Use “stay on this verse” to hold the reading until another instruction. “The next verse tells us…” is commentary.

Repeating the same direction within three seconds counts as one request. You can reverse direction immediately. If **Auto advance** just moved the screen, a “next verse” within three seconds counts as the same step.

Prayer mode uses configured phrases such as “let us pray” and “bow your heads.” “Amen” ends it. While prayer mode is active, following pauses and the controls show that status. It does not infer every prayer from its meaning. Rehearse with your speaker; switch Auto advance off when you want to hold a verse for explanation.

## Recognized passages wait for your choice

There is no confidence score, sound-check result, or readiness label that sends a caught passage live for you. New scripture suggestions do not publish automatically. Auto advance is a separate, opt-in way to follow a reading you have already put live.

Configured voice commands are separate controls and can affect the screen. Review their settings with your team before the service; a recognition score does not switch them on.

Recognition depends on usable audio, transcription, recognizable wording, and available Bible text. Its value is in helping the operator find a passage and decide what to show next.

For the manual fallback, read [how to find scripture from a phrase](09-find-scripture-from-a-phrase.md). For reviewing saved recognition examples, see [the preacher sound-check and review guide](15-preacher-sound-check-and-review.md).
