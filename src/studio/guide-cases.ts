// Tells what Studio does where somebody might expect something else, topic by topic.
import { MAX_COLUMNS } from "../lib/content/types.ts";
import type { Localized } from "../lib/types.ts";
import { forAdmins } from "./guide.ts";
import type { Topic } from "./topics.ts";

/** A situation, and what happens in it. */
interface Case {
    isForAdmins?: boolean;
    when: Localized<string>;
    then: Localized<string>;
}

const on = (vi: [when: string, then: string], en: [when: string, then: string]): Case => ({
    when: { vi: vi[0], en: en[0] },
    then: { vi: vi[1], en: en[1] },
});

export const CASES: Record<Topic, Case[]> = {
    text: [
        on(
            [
                "Không thấy {@style-h1} trong ô {@style}",
                "Tiêu đề trang đã là tiêu đề lớn. Hãy tắt {@part-title} trong tab {@display} của bài, rồi kiểu này sẽ hiện ra.",
            ],
            [
                "{@style-h1} is missing from {@style}",
                "The page title already is the large heading. Turn off {@part-title} in the lesson’s {@display} tab and the style appears.",
            ],
        ),
        on(
            [
                "Muốn căn giữa một dòng có khung",
                "Dòng có khung luôn nằm bên trái. Hãy bấm lại nút của khung đó để bỏ khung, rồi căn dòng.",
            ],
            [
                "You want to centre a line with a box",
                "Boxes always stay at the left. Click the button of the box again to remove it, then align the line.",
            ],
        ),
        on(
            [
                "Bấm {@clear}",
                "Phần bôi đen mất in đậm, in nghiêng, màu và cả liên kết. Kiểu chữ của dòng vẫn giữ nguyên.",
            ],
            ["You click {@clear}", "The selection loses bold, italic, colour and links. The style of the line stays."],
        ),
    ],
    link: [
        on(
            [
                "Muốn dẫn tới đúng một mục trong bài",
                "Mở mục đó trên trang web, sao chép địa chỉ trên trình duyệt rồi dán vào. Phần sau dấu # chỉ tới mục đó.",
            ],
            [
                "You want to link to one part of a lesson",
                "Open that part on the site and copy the address from the browser. What follows the # leads to the part.",
            ],
        ),
        on(
            [
                "Dẫn tới một bài chưa đăng",
                "Bài của bạn vẫn lưu được nhưng chưa đăng được. Studio liệt kê những bài cần đăng trước.",
            ],
            [
                "You link to a lesson that is not published",
                "You can save, but not publish. Studio lists the lessons to publish first.",
            ],
        ),
        on(
            ["Câu đã gắn liên kết ở tiếng Việt", "Bản tiếng Anh không có sẵn. Hãy chuyển sang EN rồi gắn lại."],
            [
                "The Vietnamese sentence has the link",
                "The English one does not. Switch to EN and add it there as well.",
            ],
        ),
        on(
            ["Dán liên kết Google Docs", "Người xem chỉ thấy chữ thường, vì tài liệu đó có thể không mở được với họ."],
            ["You paste a Google Docs link", "Readers see plain text, because they may not be allowed to open it."],
        ),
    ],
    list: [
        on(
            [
                "Rubik hoặc hình chen vào giữa danh sách đánh số",
                "Phần sau đếm lại từ 1. Bấm mũi tên cạnh nút đánh số rồi chọn {@continueList}.",
            ],
            [
                "A cube or a picture splits a numbered list",
                "The second half starts at 1. Click the arrow beside the numbers button and choose {@continueList}.",
            ],
        ),
        on(
            ["Nhấn Tab ở cấp thứ hai", "Không có gì xảy ra, vì danh sách chỉ có hai cấp."],
            ["You press Tab on the second level", "Nothing happens, because a list has two levels at most."],
        ),
    ],
    values: [
        on(
            ["Muốn sửa con số", "Không gõ đè được. Hãy xóa rồi chèn số khác từ menu {@parts}."],
            ["You want to change the number", "It cannot be typed over. Delete it and insert another from {@parts}."],
        ),
        on(
            ["Studio và trang web hiện hai số khác nhau", "Trang web tính lại số mỗi khi có bài được đăng."],
            ["Studio and the site show different numbers", "The site counts again each time a lesson is published."],
        ),
    ],
    cube: [
        on(
            [
                "Thêm rubik sau một rubik đã đánh dấu",
                "Rubik mới giống rubik trước về kích thước, góc nhìn và ô đánh dấu.",
            ],
            ["You add a cube after one with marks", "It starts with the same size, angle and marks as the one before."],
        ),
        on(
            [
                "Gõ r hoặc Rw",
                "Trên 3x3, r xoay hai tầng và Rw tự đổi thành r. Trên 4x4, r chỉ xoay tầng trong, còn Rr hoặc Rw xoay hai tầng.",
            ],
            [
                "You type r or Rw",
                "On a 3x3, r turns two layers and Rw becomes r. On a 4x4, r only turns the inner layer, and Rr or Rw turns two.",
            ],
        ),
        on(
            [
                "Gõ chữ vào ô công thức",
                "Chữ hiện nguyên văn và rubik không chạy theo. Có hai bước xoay liền nhau thì Studio coi là công thức và báo chỗ gõ sai.",
            ],
            [
                "You type words as an algorithm",
                "They show as they are, and the cube does not play them. With two moves in a row, Studio reads an algorithm and points out the mistake.",
            ],
        ),
        on(
            [
                "Công thức không giải hết scramble",
                "Studio nhắc nhưng vẫn lưu được, vì nhiều bước giải chỉ xong một phần của rubik.",
            ],
            [
                "The algorithm does not solve the scramble",
                "Studio tells you, but you can save. Many steps only solve part of the cube.",
            ],
        ),
        on(
            [
                "Đổi {@cubeSize}",
                "Ô xám và ô mờ được chuyển sang. Mũi tên bị bỏ, và công thức chỉ còn nếu loại rubik mới đọc được. Bấm {@undo} để lấy lại.",
            ],
            [
                "You change the {@cubeSize}",
                "Grey and faded stickers carry over. Arrows are dropped, and algorithms stay only if the new size can read them. {@undo} brings them back.",
            ],
        ),
        on(
            [
                "Muốn tự quyết số rubik trên mỗi hàng",
                "Các rubik liền nhau tự xếp theo độ rộng màn hình. Hãy đặt chúng vào {@columns} để giữ đúng số bạn muốn.",
            ],
            [
                "You want a set number of cubes per row",
                "Cubes next to each other fill the width of the screen. Put them in {@columns} to keep the number you want.",
            ],
        ),
        on(
            [
                "Nhân bản hoặc dán một rubik",
                "Bản sao là rubik mới. Dấu sao và dấu đã thuộc của người xem không đi theo.",
            ],
            [
                "You duplicate or paste a cube",
                "The copy is a new cube. Readers’ stars and learned ticks do not come along.",
            ],
        ),
    ],
    arrow: [
        on(
            ["Mũi tên không hiện", "Một đầu đang nằm trên mặt bị khuất. Hãy xoay rubik trong tab {@display}."],
            ["An arrow does not show", "One end is on a hidden face. Rotate the cube in {@display}."],
        ),
        on(
            ["Bấm nhầm điểm đầu", "Bấm lại chính điểm đó để hủy."],
            ["You click the wrong start", "Click the same spot again to cancel."],
        ),
        on(
            [
                "Đổi công thức sau khi vẽ",
                "Mũi tên giữ nguyên vị trí trên rubik chứ không đi theo viên. Hãy kiểm tra lại.",
            ],
            [
                "You change the algorithm afterwards",
                "Arrows stay at their place and do not follow a piece. Check them again.",
            ],
        ),
    ],
    columns: [
        on(
            [
                `Có từ 5 đến ${MAX_COLUMNS} cột`,
                "Các cột rộng bằng nhau và tự xuống hàng, nên không chọn được {@columnWidth}.",
            ],
            [
                `There are 5 to ${MAX_COLUMNS} columns`,
                "They share one width and wrap onto new rows, so {@columnWidth} is not offered.",
            ],
        ),
        on(
            ["Muốn đặt cột trong cột", "Không được. Hãy dùng {@arranged-rows} hoặc thêm một nhóm cột khác bên dưới."],
            [
                "You want columns inside columns",
                "That is not possible. Use {@arranged-rows}, or add other columns below.",
            ],
        ),
    ],
    steps: [
        on(
            ["Muốn thêm nút dưới rubik", "Bấm vào rubik của bước đó rồi chọn {@widget-buttons} trong menu {@parts}."],
            [
                "You want a button below the cube",
                "Click the cube of that step, then choose {@widget-buttons} in the {@parts} menu.",
            ],
        ),
        on(
            ["Đã có sẵn các cột", "Bấm vào cột rồi chọn {@arranged-steps} ở phần {@arrangement}."],
            ["You already have columns", "Click them and choose {@arranged-steps} under {@arrangement}."],
        ),
    ],
    motion: [
        on(
            ["Người xem đã giảm chuyển động trên thiết bị", "Các phần chỉ hiện dần, không trượt hay phóng to."],
            ["A reader reduced motion on their device", "The parts only fade in. They do not slide or zoom."],
        ),
        on(
            ["Cột nằm ngay đầu trang", "Phần đã hiện sẵn lúc mở trang thì đứng yên."],
            ["The columns are at the top of the page", "What is on screen as the page opens stays still."],
        ),
    ],
    picture: [
        on(
            [
                "Hình lớn hơn 1,9 MB",
                "Studio tự thu nhỏ còn rộng nhất 1800 điểm ảnh. Hình GIF thì không, nên phải dưới 1,9 MB.",
            ],
            [
                "A picture is over 1.9 MB",
                "Studio scales it down to 1800 pixels at most. It cannot do that with a GIF, which has to be under 1.9 MB.",
            ],
        ),
        on(
            ["Hình chụp bằng điện thoại có lưu vị trí", "Studio xóa thông tin vị trí khi thêm hình."],
            ["A phone photo contains its location", "Studio removes the location when you add the picture."],
        ),
        on(
            ["Dán từ Word", "Nếu có cả chữ và hình, Studio chỉ lấy chữ. Hãy thêm hình riêng."],
            [
                "You paste from Word",
                "If there is text and a picture, only the text is taken. Add the picture on its own.",
            ],
        ),
    ],
    embed: [
        on(
            ["Liên kết YouTube có mốc thời gian", "Video chạy từ đúng mốc đó."],
            ["A YouTube link has a start time", "The video starts at that time."],
        ),
        on(
            [
                "Dán liên kết Google Drive hoặc Vimeo",
                "Studio tự đổi sang trình phát của trang đó. Tệp Drive phải ở chế độ ai có liên kết đều xem được.",
            ],
            [
                "You paste a Google Drive or Vimeo link",
                "Studio switches to the player of that site. A Drive file has to be open to anyone with the link.",
            ],
        ),
        on(
            ["Muốn nhúng một bài của trang này", "Không được. Hãy gắn liên kết tới bài đó."],
            ["You want to embed a lesson of this site", "That is not possible. Link to the lesson instead."],
        ),
    ],
    buttons: [
        on(
            ["Nút để trống hoàn toàn", "Vẫn lưu được. Người xem không thấy nút đó."],
            ["A button is completely empty", "The lesson is saved, and readers do not see that button."],
        ),
        on(
            ["Nút chỉ có chữ tiếng Việt", "Bản tiếng Anh dùng tạm chữ tiếng Việt."],
            ["A button only has Vietnamese text", "The English page shows the Vietnamese text until you add one."],
        ),
    ],
    practice: [
        on(
            [
                "Bài được chọn không có đáp án nào",
                "Bài đó cần có rubik với công thức, đứng dưới tiêu đề hoặc có tên riêng.",
            ],
            [
                "The chosen lesson offers no answers",
                "It needs cubes with an algorithm, below a heading or with a title of their own.",
            ],
        ),
        on(
            ["Đổi tên tiêu đề trong bài gốc", "Đáp án đó được ghi {@answersMissing}. Hãy chọn lại tên mới."],
            ["A heading in that lesson is renamed", "Its answer says {@answersMissing}. Tick the new name."],
        ),
        on(
            [
                "Rubik trong bài làm nổi sẵn phần cần nhận ra",
                "Mở {@advanced} rồi bật {@hidesMarks}. Người xem trả lời xong mới thấy phần đó.",
            ],
            [
                "The cubes of the lesson already highlight what to recognise",
                "Open {@advanced} and turn on {@hidesMarks}. Readers then see it once they have answered.",
            ],
        ),
    ],
    solving: [
        on(
            [
                "Trang báo mục tiêu chưa được thiết lập đúng",
                "Kiểm tra tên các viên và các bước xoay. Viên đã giải sẵn phải có trong danh sách các viên cần giải.",
            ],
            [
                "The page says that a goal is not set up correctly",
                "Check the names of the pieces and the moves. A piece that is already solved must also be in the list of pieces to solve.",
            ],
        ),
        on(
            ["Mục tiêu không có độ khó được chọn", "Người xem nhận scramble có độ khó gần nhất."],
            ["A goal does not have the chosen difficulty", "Readers get a scramble of the nearest one."],
        ),
    ],
    favourites: [
        on(
            [
                "Danh sách trống trong Studio",
                "Studio không có công thức yêu thích, nên bạn chỉ thấy phần này khi mở trang web.",
            ],
            ["The list is empty in Studio", "Studio has no favourites. Open the site to see this part filled."],
        ),
        on(
            [
                "Người xem đổi điện thoại hoặc trình duyệt",
                "Danh sách không đi theo, vì trang không có tài khoản cho người xem.",
            ],
            ["A reader changes phone or browser", "The list does not follow, because readers have no accounts."],
        ),
    ],
    continue: [
        on(
            [
                "Trong Studio luôn hiện bài đầu tiên",
                "Studio không lưu chỗ đọc. Mở trang web để xem phần này đổi theo bài.",
            ],
            [
                "Studio always shows the first lesson",
                "Studio keeps no place. Open the site to see this part follow what is read.",
            ],
        ),
        on(
            ["Người xem mở trang luyện tập", "Trang đó không được tính là bài đang đọc dở."],
            ["A reader opens a page to practise on", "Such a page does not count as the lesson they stopped at."],
        ),
    ],
    page: [
        on(
            ["Đổi tên bài", "Địa chỉ của trang giữ nguyên, nên các liên kết cũ vẫn chạy."],
            ["You rename a lesson", "Its address stays the same, so old links keep working."],
        ),
        forAdmins(
            on(
                [
                    "Nút {@removeLesson} bị khóa",
                    "Đây là trang chủ, hoặc {@page-site} đang dẫn tới trang này. Hãy bỏ liên kết ở đó trước.",
                ],
                [
                    "{@removeLesson} is locked",
                    "This is the home page, or {@page-site} links to it. Remove that link first.",
                ],
            ),
        ),
        on(
            ["Tắt {@part-menu}", "Trang không còn {@part-pager}. Ai có địa chỉ vẫn mở được."],
            ["You turn off {@part-menu}", "The page has no {@part-pager}. Whoever has the address can still open it."],
        ),
        on(
            ["Không thấy nút {@part-outline} trên trang", "Bài cần có ít nhất hai {@style-h2} hoặc {@style-h3}."],
            ["The page shows no {@part-outline}", "The lesson needs at least two of {@style-h2} or {@style-h3}."],
        ),
        on(
            [
                "Không thấy người viết ở cuối bài",
                "Chưa ai trong số họ điền {@ownName}. Bạn cũng có thể gõ tên ngay trong tab {@credits}.",
            ],
            [
                "No authors show below the lesson",
                "None of them has set a {@ownName}. You can also enter a name under {@credits}.",
            ],
        ),
    ],
    blocks: [
        on(
            ["Di chuyển hoặc xóa nhầm", "Nhấn {@undo}. Thay đổi của người khác không bị hoàn tác theo."],
            ["You move or delete the wrong block", "Use {@undo}. Changes by other people are not undone."],
        ),
        on(
            ["Xóa một khối khi đang ở EN", "Khối đó mất ở cả hai ngôn ngữ."],
            ["You delete a block while in EN", "It is gone in both languages."],
        ),
        on(
            [
                "Kéo một rubik vào giữa các rubik khác",
                "Rubik nhập vào nhóm đó. Muốn tách ra, kéo nó ra ngoài hoặc chọn {@splitRow} trong menu của rubik.",
            ],
            [
                "You drop a cube between others",
                "It joins their group. To part them, drag it out or choose {@splitRow} in the menu of the cube.",
            ],
        ),
        on(
            ["Đang kéo thì đổi ý", "Nhấn Esc, hoặc thả ra bên lề trang. Khối trở về chỗ cũ."],
            ["You change your mind while dragging", "Press Esc, or let go beside the text. The block goes back."],
        ),
        on(
            [
                "Dùng điện thoại",
                "Chạm vào khối rồi kéo sáu chấm. Rubik, hình và nút thì giữ ngón tay một chút rồi kéo thẳng.",
            ],
            [
                "You are on a phone",
                "Tap a block and drag its dots. A cube, a picture or buttons can also be held for a moment and dragged.",
            ],
        ),
    ],
    languages: [
        on(
            [
                "Một đoạn chưa có bản tiếng Anh",
                "Người xem tiếng Anh thấy đoạn tiếng Việt. Trong Studio, đoạn đó được đánh dấu.",
            ],
            ["A paragraph has no English yet", "English readers see the Vietnamese one. Studio marks it for you."],
        ),
        on(
            [
                "Sửa bản tiếng Việt mà quên bản tiếng Anh",
                "Cửa sổ {@review} liệt kê những đoạn tiếng Anh vẫn như cũ. Bạn vẫn đăng được, vì sửa lỗi chính tả thì không cần dịch lại.",
            ],
            [
                "You change the Vietnamese and forget the English",
                "{@review} lists the English passages that stayed the same. You can still publish, since fixing a typo needs no new translation.",
            ],
        ),
        on(
            ["Tách một dòng làm hai", "Bản dịch ở lại với một nửa. Nửa kia cần dịch lại."],
            ["You split a line in two", "The translation stays with one half. The other needs a new one."],
        ),
        on(
            [
                "Đổi rubik, cột hoặc hình",
                "Áp dụng cho cả hai ngôn ngữ. Chỉ tên rubik, {@alt} và {@caption} là viết riêng.",
            ],
            [
                "You change a cube, a column or a picture",
                "It changes in both languages. Only cube titles, {@alt} and {@caption} are separate.",
            ],
        ),
    ],
    publish: [
        on(
            [
                "Có người vừa lưu cùng bài",
                "Studio giữ cả hai nếu sửa khác chỗ. Nếu trùng chỗ, bạn chọn {@overwrite} hoặc {@reload}.",
            ],
            [
                "Somebody just saved the same lesson",
                "Edits in different places are both kept. For the same place, choose {@overwrite} or {@reload}.",
            ],
        ),
        forAdmins(
            on(
                ["Bài nằm trong một bài chưa đăng", "Studio chưa cho đăng. Hãy đăng bài bên ngoài trước."],
                [
                    "The lesson is inside an unpublished one",
                    "Studio does not publish it. Publish the outer lesson first.",
                ],
            ),
        ),
        forAdmins(
            on(
                [
                    "Đăng rồi mà trang web chưa đổi",
                    "Trang cần vài phút. Sau 15 phút vẫn chưa xong thì Studio báo và bạn đăng lại.",
                ],
                [
                    "The site has not changed after publishing",
                    "It takes a few minutes. If it is not done after 15, Studio tells you to publish again.",
                ],
            ),
        ),
        on(
            ["Bạn là biên tập viên", "Bạn lưu được bản nháp. Quản trị viên xem lại rồi đăng."],
            ["You are an editor", "You can save drafts. An administrator checks and publishes them."],
        ),
        on(
            [
                "Mất mạng hoặc hết phiên đăng nhập",
                "Chữ bạn viết vẫn còn trên màn hình. Có mạng hoặc đăng nhập lại rồi lưu.",
            ],
            [
                "The connection or your session is lost",
                "Your text stays on screen. Reconnect or sign in again, then save.",
            ],
        ),
    ],
    lessons: [
        on(
            ["Muốn tạo bài ở cấp thứ tư", "Danh sách chỉ có ba cấp. Hãy đặt bài ở cấp trên."],
            ["You want a fourth level", "The list has three. Put the lesson one level higher."],
        ),
        forAdmins(
            on(
                ["Xóa bài có bài con", "Hãy xóa các bài con trước."],
                ["You delete a lesson with others inside", "Delete the ones inside first."],
            ),
        ),
    ],
    site: [
        on(
            ["Dẫn tới một trang ở đây", "Trang đó bị khóa xóa cho tới khi bạn bỏ liên kết."],
            ["You link to a page here", "That page cannot be deleted until you remove the link."],
        ),
    ],
    tasks: [
        on(
            ["Muốn xóa một việc", "Bạn xóa được việc do mình ghi. Quản trị viên xóa được mọi việc."],
            ["You want to delete one", "You can delete your own, and administrators can delete all of them."],
        ),
    ],
    reports: [
        on(
            [
                "Một bài không nhận được phản hồi",
                "Xem {@part-report} trong tab {@display} của bài đó có đang tắt không.",
            ],
            ["A lesson gets no reports", "Check whether {@part-report} is off in the {@display} tab of that lesson."],
        ),
        forAdmins(
            on(
                ["Muốn xóa hẳn", "Chỉ quản trị viên xóa được, và không hoàn tác được."],
                ["You want to delete one", "Only administrators can, and it cannot be undone."],
            ),
        ),
    ],
    stats: [
        on(
            [
                "Số người xem là số ước tính",
                "Hai người dùng chung mạng và cùng loại máy được tính là một. Người đổi từ Wi-Fi sang 4G được tính là hai.",
            ],
            [
                "The number of readers is an estimate",
                "Two people on the same network with the same kind of device count as one. Someone who changes from Wi-Fi to mobile data counts as two.",
            ],
        ),
        on(
            [
                "Tên riêng bị tính là chưa dịch",
                "Studio đếm mọi chữ có dấu chưa có bản dịch. Nhập lại tên đó ở phần tiếng Anh để không bị đếm nữa.",
            ],
            [
                "A name counts as untranslated",
                "Every text with Vietnamese letters and no translation counts. Enter the name in English as well to take it off.",
            ],
        ),
    ],
    people: [
        on(
            ["Người khác đang gõ mà bạn không thấy chữ", "Chữ của họ hiện sau khi họ lưu."],
            ["Somebody types and you do not see it", "Their text appears after they save."],
        ),
        forAdmins(
            on(
                [
                    "Thêm người khi Studio chạy trên máy của bạn",
                    "Tài khoản mới chỉ có trên máy. Chạy lệnh bun run accounts để đưa lên web.",
                ],
                [
                    "You add somebody in Studio on your own computer",
                    "The account is only there. Run bun run accounts to put it online.",
                ],
            ),
        ),
        forAdmins(
            on(
                ["{@switchOff} một người đang mở Studio", "Họ mất quyền ngay và không lưu được nữa."],
                ["You choose {@switchOff} for somebody who is online", "They lose access at once and cannot save."],
            ),
        ),
        forAdmins(
            on(
                ["Chỉ còn một quản trị viên", "Studio không cho khóa, xóa hay đổi vai trò của người đó."],
                ["Only one administrator is left", "Studio does not let you suspend, delete or change them."],
            ),
        ),
    ],
    account: [
        forAdmins(
            on(
                [
                    "Không thấy {@changePassword} và {@signOut}",
                    "Studio đang chạy trên máy của bạn nên không cần đăng nhập.",
                ],
                [
                    "{@changePassword} and {@signOut} are missing",
                    "Studio is running on your own computer and needs no sign-in.",
                ],
            ),
        ),
        on(
            ["Đổi mật khẩu", "Các thiết bị khác của bạn phải đăng nhập lại."],
            ["You change your password", "Your other devices have to sign in again."],
        ),
        on(
            ["Đổi màu các mặt rubik", "Chỉ Studio của bạn đổi. Người xem vẫn thấy màu của trang web."],
            ["You change the colours of the cube", "Only your Studio changes. Readers keep the colours of the site."],
        ),
    ],
};
