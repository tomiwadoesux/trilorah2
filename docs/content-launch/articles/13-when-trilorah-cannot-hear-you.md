---
title: "No scripture appearing? Check sound, words, then recognition."
slug: "when-trilorah-cannot-hear-you"
audience: "An operator troubleshooting sermon listening"
question: "Is the problem the audio input, transcription, or scripture recognition?"
proposed_publication_date: "2026-06-23"
schedule_note: "Planning date requested for March–July 2026; not a publication record"
status: "draft — source reviewed; hardware/error-state walkthrough and visuals pending"
reviewed_on: "2026-12-22"
task_ids: [speech.configure-language, speech.configure-engine, audio.troubleshoot, audio.choose-input, audio.start-stop-listening, scripture.catch-and-project, notifications.resolve]
---

# No scripture appearing? Check sound, words, then recognition.

If Trilorah is not suggesting scripture, check three things in order: is sound arriving, are new words appearing, and do those words identify a passage?

Start at the first stage that fails. Changing scripture settings will not fix a muted input.

| What you see | Check next |
|---|---|
| No response on the audio level | Input, connection, mute and microphone permission |
| Level responds, but no new words | Speech-engine status and errors |
| New words appear, but no passage | Transcribed reference, quotation or search clue |

## 1. Check the audio input

Open **Audio** beneath preview and select the microphone or soundboard feed you intend to use. Start listening and speak into that source.

If the level does not respond, check the cable or interface, the source's mute setting and microphone access in the computer's privacy settings. After reconnecting equipment, inspect the device list again; the saved input may no longer be available.

Choosing a different input while listening restarts listening. Speak again after the change rather than relying on the earlier level reading.

For a phone microphone, check that the phone is connected, then select **Use phone audio**. Connecting the phone and making it the active input are separate steps.

## 2. Look for fresh words

Once the level responds, say a complete sentence you have not used in this check. Look for those words in the transcript.

If they do not appear, read the speech status and notifications. The engine may still be starting or may have reported a problem. Local speech needs its model on this computer. Cloud speech needs a working connection and configured access.

Stop listening and open **Settings → Audio & speech**. Confirm **Service language** and look for the selected model. Finish its download if needed. If it’s different from the recommendation, look under **Advanced · Other offline models**.

If **Download** is unavailable and you see a storage warning, free the amount shown on the drive where Trilorah stores models. You can remove an unused model under **Advanced · Other offline models**. Wait for the free space figure to update, then try again.

While offline speech catches up, Trilorah can pause automatic suggestions for paraphrases. You can still search for a verse yourself. Trilorah keeps checking for spoken references and quotations as it processes the audio.

If you see **Speech fell behind**, close busy apps and choose **Check** while projecting. When Trilorah recommends a lighter model, choose **Download & use** or **Use** to switch. If Deepgram loses its connection, choose **Switch to offline** and use an installed model. Start listening again and check a fresh sentence.

The listening button can change before startup finishes. Earlier transcript text can also remain visible. Neither confirms that the app is transcribing this microphone now.

Follow the action in any error notice and repeat the sentence. Dismissing a notice does not fix the cause.

## 3. Check what was recognised

If fresh words appear, read them. Did the transcript capture the book name and numbers correctly? Did the preacher give a full reference, quote a distinctive phrase, or only mention a broad idea?

With **Moonshine Small** for English, Trilorah can confirm a verse number from the audio without changing the transcript. If the preacher repeats “verse twenty-nine” after reading Isaiah 40:28, you may see Isaiah 40:29 in Preview even if the transcript has the number wrong. Check the passage against what you heard before sending it live.

During rehearsal, try one complete reference. If that produces a suggestion but a loose paraphrase does not, investigate the wording rather than changing the microphone again.

During a service, use manual reference lookup or [search by phrase](09-find-scripture-from-a-phrase.md) when needed. Read the candidate before choosing it. Recognising scripture does not automatically put that suggestion on screen.

## Know what the practice sermon tests

The practice sermon supplies simulated transcript text. It can exercise scripture recognition, but it does not test your microphone or real speech transcription.

It also uses the app's normal recognition and output controls. Run it during rehearsal, then return to the real input and repeat your spoken check.

If you need help, describe the last stage that worked and include the error wording: “The audio level moves, but no new transcript appears” gives someone a useful place to start.

For a fresh setup, follow [the microphone guide](03-connect-a-microphone.md). For how references and quotations become suggestions, read [the recognition guide](04-how-scripture-recognition-works.md).
