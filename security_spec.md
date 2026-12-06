# Firestore Security Specification (Phase 0: Payload-First Security TDD)

## 1. Data Invariants & Relationship Mapping
- **Master Source of Truth**: `/teachers/{teacherId}` (where `teacherId == request.auth.uid` and `request.auth.token.email_verified == true`).
- **Invariant 1 (Strict Teacher Isolation & PII Protection)**: A teacher can ONLY read, create, update, or delete their own `/teachers/{teacherId}` profile document. Listing `/teachers` is strictly forbidden (`allow list: if false`).
- **Invariant 2 (Class Ownership & Master Gate)**: Every class in `/teachers/{teacherId}/classes/{classId}` MUST have `teacherId == teacherId == request.auth.uid`, an existing parent `/teachers/{teacherId}` document, `rollDigits in [2, 3, 4, 5]`, and immutable `teacherId` & `createdAt`.
- **Invariant 3 (Student Roster Subcollection & Relational Sync)**: Every student in `/teachers/{teacherId}/classes/{classId}/students/{studentId}` MUST belong to an existing parent class owned by `teacherId`, have `teacherId == request.auth.uid` and `classId == classId`, numeric `rollNumber` matching `^[0-9]{1,10}$`, and immutable `teacherId`, `classId`, and `createdAt`.
- **Invariant 4 (OMR Result Integrity & Bounded Breakdown)**: Every scanned OMR result in `/teachers/{teacherId}/omrResults/{resultId}` MUST belong to an existing parent `/teachers/{teacherId}` document, have `teacherId == request.auth.uid`, `rosterMatchStatus in ['MATCHED', 'UNMAPPED', 'MANUAL']`, `totalQuestions` between `1` and `80`, and a strictly bounded `breakdown` array (`size() <= 80`) where element 0 (if present) is a `map`.
- **Invariant 5 (Temporal Integrity)**: All `createdAt` timestamps MUST equal `request.time` on creation and remain immutable on updates; all `updatedAt` timestamps MUST equal `request.time` on both creation and updates.
- **Invariant 6 (Zero-Trust List Queries)**: Every `allow list` rule evaluates `resource.data.teacherId == request.auth.uid` without placing `get()` or `exists()` inside `allow list`.
- **Invariant 7 (Digital Library Public Read & Admin-Only Write)**: Documents in `/studyLibraryResources/{resourceId}` are publicly readable (`allow get`, `allow list`) ONLY when `existing().isPublic == true` (no `get()`/`exists()` inside `allow list`). Creating, updating, or deleting `/studyLibraryResources/{resourceId}` is strictly restricted to verified admins (`isAdmin()` checking `isVerifiedUser()` + bootstrapped admin email `tripathyumakanta3@gmail.com` or `/admins/$(request.auth.uid)`), enforcing `isValidStudyLibraryResource()`, bounded arrays (`slides <= 30`, `flashcards <= 60`, `quizQuestions <= 30`), immutable `id`/`uploadedByUid`/`createdAt`, and server timestamps (`request.time`).
- **Invariant 8 (Subjective Evaluation Marks & Zero Answer-Copy Storage)**: Every synced subjective paper evaluation in `/teachers/{teacherId}/subjectiveEvaluations/{evalId}` MUST belong to an existing parent `/teachers/{teacherId}`, have `teacherId == teacherId == request.auth.uid`, valid `strictness in ['lenient', 'balanced', 'strict']`, strictly bounded arrays (`questions <= 60`, `strengths <= 10`, `improvementPlan <= 10`), no raw image/PDF blobs allowed (strict `hasOnly()`), and immutable `teacherId` & `createdAt`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Cross-Tenant Read**: Teacher B attempts `get` on `/teachers/teacherA/classes/cls1`.
2. **Unverified Email Spoof**: Signed-in user with `email_verified: false` attempts `create` on `/teachers/{uid}`.
3. **Teacher Directory Scraping**: Authenticated teacher attempts `list` on `/teachers`.
4. **Shadow Ghost Field Injection (Class Create)**: Teacher A creates a class with an undocumented ghost field `isAdmin: true`.
5. **Identity Spoofing (Class Create)**: Teacher A creates a class under `/teachers/teacherA/classes/cls1` with `teacherId: "teacherB"`.
6. **ID Poisoning**: Teacher A attempts to create a class with an invalid path ID containing spaces/symbols or > 128 chars.
7. **Orphaned Student Write**: Teacher A attempts to create `/teachers/teacherA/classes/nonexistentClass/students/stu1` without a parent class document.
8. **Roll Number Regex Violation**: Teacher A creates a student with `rollNumber: "ABC-99"` (non-numeric).
9. **Roll Digits Enum Violation**: Teacher A updates a class with `rollDigits: 9` (outside `[2, 3, 4, 5]`).
10. **Immutable Field Tampering**: Teacher A attempts to modify `createdAt` or `teacherId` during an OMR result update.
11. **Value Poisoning / Denial of Wallet (Oversized Array)**: Teacher A attempts to write an OMR result with `breakdown` containing 85 entries (`> 80`) or a 600-character `sheetNotes` string (`> 500`).
12. **Client-Spoofed Timestamp**: Teacher A creates an OMR result using a fabricated client timestamp instead of `serverTimestamp()` (`request.time`).
13. **Non-Admin Student Write Escalation (Digital Library)**: Verified non-admin student attempts `create`, `update`, or `delete` on `/studyLibraryResources/{resourceId}`.
14. **Unverified Admin Email Spoof (Digital Library)**: User with matching admin email but `email_verified: false` attempts to write to `/studyLibraryResources/{resourceId}`.
15. **Ghost Student Copy Blob Injection (Subjective Evaluation)**: Teacher A attempts to persist an undocumented `studentSheetImageBase64` field in `/teachers/teacherA/subjectiveEvaluations/{evalId}`.
16. **Cross-Tenant Subjective Marks Read**: Teacher B attempts `get` on `/teachers/teacherA/subjectiveEvaluations/eval-1`.
