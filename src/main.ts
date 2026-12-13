//todo: 以下标记可能被typescript过滤掉，需要找个更妥当的办法导入js
//@include "./xtools/xlib/GenericUI.jsx";
//@include "./xtools/xlib/LogWindow.js";
//@include  "my_action.js"
//@include "./jam/jamJSON.jsxinc"

/// <reference path="legacy.d.ts" />
/// <reference path="i18n.ts" />
/// <reference path="version.ts" />
/// <reference path="custom_options.ts" />
/// <reference path="importer.ts" />
/// <reference path="text_parser.ts" />
/// <reference path="common.ts" />

namespace LabelPlus {

interface CustomOptionsPicker { (opts: CustomOptions, toFile: boolean): CustomOptions | null };
interface PanelDesc {
    x?: number,
    y?: number,
    getOption?: CustomOptionsPicker,
}

class LabelPlusInput extends GenericUI {
    private opts: CustomOptions;
    private lpFile: LpFile | null = null;

    private inputPnl: any;
    private outputPnl: any;
    private stylePnl: any;
    private automationPnl: any;

    constructor() {
        super();
        this.saveIni = false;
        this.hasBorder = false;
        this.settingsPanel = false;
        this.winRect = { x: 200, y: 200, w: 760, h: 550 };
        this.center = true;
        this.title = I18n.APP_NAME + " " + VERSION;
        this.notesSize = 0;
        this.processTxt = I18n.BUTTON_RUN;
        this.cancelTxt = I18n.BUTTON_CANCEL;

        try {
            this.opts = readIni(DEFAULT_INI_PATH); // try to load auto saved ini
            log("read option from " + DEFAULT_INI_PATH + "OK");
        } catch {
            this.opts = new CustomOptions();
            log("read option from " + DEFAULT_INI_PATH + "failed");
        }
    }

    private getMatchedFileList = () => {
        let pnl = this.inputPnl;
        let selectedList = getSelectedItemsText(pnl.chooseImageListBox);
        let fileList = getImageFilesListOfPath(pnl.sourceTextBox.text);
        let replaceImgSuffix = (pnl.replaceImgSuffixCheckBox.value) ? pnl.replaceImgSuffixTextbox.text : "";
        let matchImgByOrder = pnl.matchImgByOrderCheckBox.value;
        let arr: ImageInfo[] = [];
        for (let i = 0; i < selectedList.length; i++) {
            let filename  = selectedList[i].text;
            let fileindex = selectedList[i].index;
            if (matchImgByOrder) {
                arr.push({
                    file: filename,
                    matched_file: (fileList.length > fileindex) ? fileList[fileindex] : "",
                    index: fileindex
                });
            }
            else if (replaceImgSuffix !== "") {
                arr.push({
                    file: filename,
                    matched_file: filename.substring(0, filename.lastIndexOf(".")) + replaceImgSuffix,
                    index: fileindex
                });
            }
            else {
                arr.push({
                    file: filename,
                    matched_file: filename,
                    index: fileindex
                });
            }
        }
        return arr;
    }

    private optPickers: CustomOptionsPicker[] = [];
    private addToPickerList = (picker?: CustomOptionsPicker) => {
        if (picker)
            this.optPickers[this.optPickers.length] = picker;
    }

    private uiLpTextSelect = (pnl: any): PanelDesc => {
        let xx: number = 30, yy: number = 11;
        pnl.lpTextFileLabel = pnl.add('statictext', [xx, yy, xx + 110, yy + 20], I18n.LABEL_TEXT_FILE);
        xx += 110;
        pnl.lpTextFileTextBox = pnl.add('edittext', [xx, yy, xx + 230, yy + 20], '');
        pnl.lpTextFileTextBox.enabled = false;
        xx += 230;
        pnl.lpTextFileBrowseButton = pnl.add('button', [xx, yy - 2, xx + 30, yy + 20], '...');
        xx += 30;
        yy += 20;
        pnl.lpTextFileBrowseButton.onClick = () => {
            let inputPnl = this.inputPnl;
            let outputPnl = this.outputPnl;
            let automationPnl = this.automationPnl;

            let fmask = "*.txt;*.json";
            let f = File.openDialog(I18n.LABEL_TEXT_FILE, fmask);
            if (f && f.exists) {
                pnl.lpTextFileTextBox.text = f.fsName;
                let fl = new Folder(f.path);
                inputPnl.sourceTextBox.text = fl.fsName;
                outputPnl.targetTextBox.text = fl.fsName + dirSeparator + 'output';

                // detect images source sub dir
                let src_subdirs = ["images", "image", "img", "source", "图源"];
                for (let subdir of src_subdirs) {
                    let dir_path = fl.fsName + dirSeparator + subdir;
                    if (FolderIsExists(dir_path)) {
                        log("dectect images source: " + dir_path);
                        inputPnl.sourceTextBox.text = dir_path;
                        break;
                    }
                }
            } else {
                return {};        // cancel by user
            }

            // load lptext file
            let lpFile = lpTextParser(f.fsName);
            if (lpFile === null) {
                alert(I18n.ERROR_PARSER_LPTEXT_FAIL);
                return {};
            }
            this.lpFile = lpFile;
            this.allPanelEnable(true);

            // fill ui elements
            inputPnl.chooseImageListBox.removeAll();
            inputPnl.chooseGroupListBox.removeAll();
            // reset dialog-overlay group dropdown for the new file (keep the empty item)
            automationPnl.overlayPnl.addGroupList.removeAll();
            automationPnl.overlayPnl.addGroupList.add('item', "");
            for (let key in lpFile.images) {
                let item = inputPnl.chooseImageListBox.add('item', key);
                item.selected = true;
            }
            for (let i = 0; i < lpFile.groups.length; i++) {
                let g = lpFile.groups[i];
                let groupItem = inputPnl.chooseGroupListBox.add('item', g, i);
                groupItem.selected = true;

                // dialog overlay
                {
                    let doPnl = automationPnl.overlayPnl;
                    if (doPnl.groupTextBox.text == "") { // first group
                        doPnl.groupTextBox.text = g;
                    }
                    doPnl.addGroupList.add('item', g, i);
                }
            }
            return {};
        };

        let getOption = (opts: CustomOptions, toFile: boolean): CustomOptions | null => {
            if (!toFile) {
                // labeplus text file
                let f = new File(pnl.lpTextFileTextBox.text);
                if (!f || !f.exists) {
                    alert(I18n.ERROR_NOT_FOUND_LPTEXT);
                    return null;
                }
                let lpFile = lpTextParser(pnl.lpTextFileTextBox.text);
                if (lpFile === null) {
                    alert(I18n.ERROR_PARSER_LPTEXT_FAIL);
                    return null;
                }
                opts.lpTextFilePath = pnl.lpTextFileTextBox.text;
            }

            return opts;
        }

        return {x: xx, y:yy, getOption: getOption};
    }

    private uiInputPanel = (pnl: any): PanelDesc => {
        let xOfs = 16, yOfs = 16;
        let xx = xOfs,  yy = yOfs;

        pnl.text = I18n.PANEL_INPUT;

        // image source folder select
        pnl.sourceLabel = pnl.add('statictext', [xx, yy, xx + 80, yy + 20], I18n.LABEL_SOURCE);
        xx += 90;
        pnl.sourceTextBox = pnl.add('edittext', [xx, yy, xx + 530, yy + 20], '');
        xx += 540;
        pnl.sourceBrowse = pnl.add('button', [xx, yy - 2, xx + 30, yy + 20], '...');
        pnl.sourceBrowse.onClick = () => {
            try {
                let def :string = (pnl.sourceTextBox.text ?
                    pnl.sourceTextBox.text : Folder.desktop);
                let f = Stdlib.selectFolder(I18n.LABEL_SOURCE, def);
                if (f) {
                    pnl.sourceTextBox.text = f.fsName;
                }
            } catch (e) {
                alert(Stdlib.exceptionMessage(e));
            }
        };
        xx = xOfs;
        yy += 28;

        // match image file by order
        pnl.matchImgByOrderCheckBox = pnl.add('checkbox', [xx, yy, xx + 220, yy + 20], I18n.CHECKBOX_MATCH_IMG_BY_ORDER);
        pnl.matchImgByOrderCheckBox.helpTip = I18n.TIP_MATCH_BY_ORDER;
        pnl.matchImgByOrderCheckBox.onClick = () => {
            if (pnl.matchImgByOrderCheckBox.value) {
                pnl.replaceImgSuffixCheckBox.value = false; // incompatible to "replace image suffix"
                Emit(pnl.replaceImgSuffixCheckBox.onClick);
            }
        }
        xx += 225;
        pnl.checkSourceMatchButton = pnl.add('button', [xx, yy - 2, xx + 140, yy + 20], I18n.BUTTON_SOURCE_CHECK_MATCH);
        pnl.checkSourceMatchButton.helpTip = I18n.TIP_CHECK_MATCH;
        pnl.checkSourceMatchButton.onClick = () => { // preview button
            let matchList = this.getMatchedFileList();
            var logwin = new LogWindow(I18n.BUTTON_SOURCE_CHECK_MATCH);
            for (let i = 0; i < matchList.length; i++) {
                if (matchList[i].matched_file == "") {
                    logwin.append(matchList[i].file + " -> " + I18n.ERROR_NO_MATCH_IMG);
                }
                else {
                    let found = FileIsExists(pnl.sourceTextBox.text + dirSeparator + matchList[i].matched_file);
                    logwin.append(matchList[i].file + "(" + matchList[i].matched_file + ")" + " -> " + (found ? "OK" : I18n.ERROR_NO_MATCH_IMG));
                }
            }
            logwin.show();
        }
        xx = xOfs;
        yy += 28;

        // replace image suffix
        pnl.replaceImgSuffixCheckBox = pnl.add('checkbox', [xx, yy, xx + 220, yy + 20], I18n.CHECKBOX_REPLACE_IMG_SUFFIX);
        pnl.replaceImgSuffixCheckBox.helpTip = I18n.TIP_REPLACE_SUFFIX;
        pnl.replaceImgSuffixCheckBox.onClick = () => {
            if (pnl.replaceImgSuffixCheckBox.value) {
                pnl.matchImgByOrderCheckBox.value = false; // incompatible to "match image file by order"
                Emit(pnl.matchImgByOrderCheckBox.onClick);
            }
            let enable = pnl.replaceImgSuffixCheckBox.value;
            pnl.replaceImgSuffixTextbox.enabled = enable;
            pnl.setSourceFileTypeList.enabled = enable;
        }
        xx += 225;
        pnl.replaceImgSuffixTextbox = pnl.add('edittext', [xx, yy, xx + 160, yy + 20]);
        pnl.replaceImgSuffixTextbox.helpTip = I18n.TIP_REPLACE_SUFFIX;
        xx += 165;
        let type_list = [""];
        type_list = type_list.concat(image_suffix_list);
        pnl.setSourceFileTypeList = pnl.add('dropdownlist', [xx, yy - 1, xx + 55, yy + 21], type_list);
        let func = () => {
            pnl.replaceImgSuffixTextbox.text = pnl.setSourceFileTypeList.selection.text;
            pnl.setSourceFileTypeList.onChange = undefined;
            pnl.setSourceFileTypeList.selection = pnl.setSourceFileTypeList.find("");
            pnl.setSourceFileTypeList.onChange = func;
        }
        pnl.setSourceFileTypeList.onChange = func;
        xx = xOfs;
        yy += 28;

        // overlay manual folder (涂白文件夹，可选)
        pnl.overlayManualLabel = pnl.add('statictext', [xx, yy, xx + 80, yy + 20], I18n.LABEL_OVERLAY_MANUAL);
        xx += 90;
        pnl.overlayManualTextBox = pnl.add('edittext', [xx, yy, xx + 530, yy + 20], '');
        pnl.overlayManualTextBox.helpTip = I18n.TIP_OVERLAY_MANUAL;
        xx += 540;
        pnl.overlayManualBrowse = pnl.add('button', [xx, yy - 2, xx + 30, yy + 20], '...');
        pnl.overlayManualBrowse.onClick = () => {
            try {
                let def: string = (pnl.overlayManualTextBox.text ?
                    pnl.overlayManualTextBox.text : (pnl.sourceTextBox.text ? pnl.sourceTextBox.text : Folder.desktop));
                let f = Stdlib.selectFolder(I18n.LABEL_OVERLAY_MANUAL, def);
                if (f) {
                    pnl.overlayManualTextBox.text = f.fsName;
                }
            } catch (e) {
                alert(Stdlib.exceptionMessage(e));
            }
        };
        xx = xOfs;
        yy += 28;

        // selct img
        yOfs = yy;
        pnl.chooseImageLabel = pnl.add('statictext', [xx, yy, xx + 180, yy + 20], I18n.LABEL_SELECT_IMG);
        yy += 25;
        pnl.chooseImageListBox = pnl.add('listbox', [xx, yy, xx + 320, yy + 185], [], { multiselect: true });

        // select label group
        yy = yOfs;
        xx = xOfs + 342;
        pnl.chooseGroupLabel = pnl.add('statictext', [xx, yy, xx + 180, yy + 20], I18n.LABEL_SELECT_GROUP);
        yy += 25;
        pnl.chooseGroupListBox = pnl.add('listbox', [xx, yy, xx + 320, yy + 185], [], { multiselect: true });
        xx = xOfs;
        yy += 193;

        // tip for multiple selection
        let tipText = pnl.add('statictext', [xx, yy, xx + 640, yy + 24], I18n.LABEL_SELECT_TIP, { multiline: true });
        styleDim(tipText);

        let getOption = (opts: CustomOptions, toFile: boolean): CustomOptions | null => {
            if (!toFile) {
                // image source folder
                let f = new Folder(pnl.sourceTextBox.text);
                if (!f || !f.exists) {
                    alert(I18n.ERROR_NOT_FOUND_SOURCE);
                    return null;
                }
                opts.source = f.fsName;

                // overlay manual folder (optional)
                if (pnl.overlayManualTextBox.text !== "") {
                    let ov = new Folder(pnl.overlayManualTextBox.text);
                    if (!ov.exists) {
                        alert(I18n.ERROR_NOT_FOUND_OVERLAY);
                        return null;
                    }
                    opts.overlayManualSource = ov.fsName;
                } else {
                    opts.overlayManualSource = "";
                }

                // images select
                if (!pnl.chooseImageListBox.selection || pnl.chooseImageListBox.selection.length == 0) {
                    alert(I18n.ERROR_NO_IMG_CHOOSED);
                    return null;
                }
                opts.imageSelected = this.getMatchedFileList();

                // label groups
                if (!pnl.chooseGroupListBox.selection || pnl.chooseGroupListBox.selection.length == 0) {
                    alert(I18n.ERROR_NO_LABEL_GROUP_CHOOSED);
                    return null;
                }
                opts.groupSelected = [];
                for (let i = 0; i < pnl.chooseGroupListBox.selection.length; i++) {
                    opts.groupSelected[i] = pnl.chooseGroupListBox.selection[i].text;
                }
            }
            return opts;
        }

        return {x: xx, y:yy, getOption: getOption };
    }

    private uiOutputPanel = (pnl: any): PanelDesc => {
        let xOfs = 30, yOfs = 98;
        let xx = xOfs,  yy = yOfs;

        pnl.text = I18n.PANEL_OUTPUT;

        // output folder
        pnl.targetLabel = pnl.add('statictext', [xx, yy, xx + 130, yy + 20], I18n.LABEL_TARGET);
        xx += 140;
        pnl.targetTextBox = pnl.add('edittext', [xx, yy, xx + 450, yy + 20], '');
        xx += 458;
        pnl.targetBrowse = pnl.add('button', [xx, yy - 2, xx + 30, yy + 20], '...');
        pnl.targetBrowse.onClick = () => {
            try {
                let f;
                let def = pnl.targetTextBox.text;
                if (!def) {
                    if (pnl.sourceTextBox.text) {
                        def = pnl.sourceTextBox.text;
                    } else {
                        def = Folder.desktop;
                    }
                }
                f = Stdlib.selectFolder(I18n.LABEL_TARGET, def);

                if (f) {
                    pnl.targetTextBox.text = f.fsName;
                }
            } catch (e) {
                alert(Stdlib.exceptionMessage(e));
            }
        };
        xx = xOfs;
        yy += 36;

        // output file type
        pnl.outputTypeLabel = pnl.add('statictext', [xx, yy, xx + 130, yy + 20], I18n.LABEL_OUTPUT_FILE_TYPE);
        let type_arr: string[] = [];
        for (let i = 0; i < OptionOutputType._count; i++) {
            type_arr[i] = OptionOutputType[i];
        }
        xx += 140;
        pnl.outputTypeList = pnl.add('dropdownlist', [xx, yy - 1, xx + 100, yy + 21], type_arr);
        xx = xOfs;
        yy += 36;

        // options box
        let optPnl = pnl.add('panel', [16, 178, 678, 274], I18n.PANEL_OUTPUT_OPTIONS);

        // ignore images with no label
        pnl.ignoreNoLabelImgCheckBox = optPnl.add('checkbox', [20, 12, 240, 32], I18n.CHECKBOX_IGNORE_NO_LABEL_IMG);
        pnl.ignoreNoLabelImgCheckBox.value = true;

        // do not close image document after importing complete
        pnl.notCloseCheckBox = optPnl.add('checkbox', [355, 12, 575, 32], I18n.CHECKBOX_NOT_CLOSE);

        // output label index as text layer
        pnl.outputLabelIndexCheckBox = optPnl.add('checkbox', [20, 37, 240, 57], I18n.CHECKBOX_OUTPUT_LABEL_INDEX);
        pnl.outputLabelIndexCheckBox.helpTip = I18n.TIP_OUTPUT_LABEL_INDEX;

        // do not create layer group
        pnl.noLayerGroupCheckBox = optPnl.add('checkbox', [355, 37, 575, 57], I18n.CHECKBOX_NO_LAYER_GROUP);
        pnl.noLayerGroupCheckBox.helpTip = I18n.TIP_NO_LAYER_GROUP;

        // ppi
        pnl.setPPICheckBox = optPnl.add('checkbox', [20, 62, 120, 82], I18n.CHECKBOX_SET_PPI);
        pnl.setPPICheckBox.helpTip = I18n.TIP_SET_PPI;
        pnl.setPPICheckBox.onClick = () => {
            pnl.ppiTextBox.enabled = pnl.setPPICheckBox.value;
        }
        pnl.ppiTextBox = optPnl.add('edittext', [125, 62, 175, 82]);
        pnl.ppiTextBox.helpTip = I18n.TIP_SET_PPI;
        pnl.ppiTextBox.enabled = false;
        pnl.ppiTextBox.text = "300";
        xx = xOfs;
        yy += 36;

        let opts = this.opts;
        if (opts.outputLabelIndex !== undefined) {
            pnl.outputLabelIndexCheckBox.value = opts.outputLabelIndex;
            Emit(pnl.outputLabelIndexCheckBox.onClick);
        }
        if (opts.ignoreNoLabelImg !== undefined) {
            pnl.ignoreNoLabelImgCheckBox.value = opts.ignoreNoLabelImg;
            Emit(pnl.ignoreNoLabelImgCheckBox.onClick);
        }
        if (opts.outputType !== undefined) {
            let typeName = OptionOutputType[opts.outputType];
            if (typeName !== undefined) {
                let item = pnl.outputTypeList.find(typeName);
                if (item !== null) {
                    pnl.outputTypeList.selection = item;
                }
            }
        }
        if (opts.notClose !== undefined) {
            pnl.notCloseCheckBox.value = opts.notClose;
            Emit(pnl.notCloseCheckBox.onClick);
        }
        if (opts.noLayerGroup !== undefined) {
            pnl.noLayerGroupCheckBox.value = opts.noLayerGroup;
            Emit(pnl.noLayerGroupCheckBox.onClick);
        }
        if (typeof opts.ppi === "number" && isFinite(opts.ppi) && opts.ppi !== 0) {
            pnl.setPPICheckBox.value = true;
            pnl.ppiTextBox.text = opts.ppi.toString();
            Emit(pnl.setPPICheckBox.onClick);
        }

        let getOption = (opts: CustomOptions, toFile: boolean): CustomOptions | null => {
            if (!toFile) {
                // image target folder
                let f = new Folder(pnl.targetTextBox.text);
                if (!f.exists) {
                    if (!f.create()) {
                        alert(I18n.ERROR_CREATE_NEW_FOLDER);
                        return null;
                    }
                }
                opts.target = f.fsName;
            }
            opts.outputType = <number>pnl.outputTypeList.selection.index;
            opts.outputLabelIndex = pnl.outputLabelIndexCheckBox.value;
            opts.ignoreNoLabelImg = pnl.ignoreNoLabelImgCheckBox.value;
            opts.notClose = pnl.notCloseCheckBox.value;
            opts.noLayerGroup = pnl.noLayerGroupCheckBox.value;
            if (pnl.setPPICheckBox.value) {
                let ppi = Number(pnl.ppiTextBox.text);
                if (!isFinite(ppi) || ppi <= 0) {
                    alert(I18n.ERROR_INVALID_PPI);
                    return null;
                }
                opts.ppi = ppi;
            } else {
                opts.ppi = 0;
            }
            return opts;
        }

        return {getOption: getOption};
    }

    private uiStylePanel = (pnl: any): PanelDesc => {
        let xOfs = 16, yOfs = 28;
        let xx = xOfs,  yy = yOfs;

        pnl.text = I18n.PANEL_STYLE;

        // template settings
        pnl.docTemplatePnl = pnl.add('panel', [xx, yy, xx + 662, yy + 76], I18n.PANEL_TEMPLATE_SETTING);

        let pnll: any = pnl.docTemplatePnl;
        let xxxOfs: number = 16;
        let xxx: number = xxxOfs;
        let yyy: number = 10;
        pnll.autoTemplateRb = pnll.add('radiobutton',  [xxx, yyy, xxx + 200, yyy + 20], I18n.RB_TEMPLATE_AUTO); xxx += 220;
        pnll.autoTemplateRb.helpTip = I18n.TIP_TEMPLATE_AUTO;
        pnll.autoTemplateRb.value = true;
        pnll.noTemplateRb = pnll.add('radiobutton',  [xxx, yyy, xxx + 200, yyy + 20], I18n.RB_TEMPLATE_NO); xxx += 220;
        xxx = xxxOfs;
        yyy += 30;
        pnll.customTemplateRb = pnll.add('radiobutton', [xxx, yyy, xxx + 130, yyy + 20], I18n.RB_TEMPLATE_CUSTOM); xxx += 140;
        pnll.customTemplateRb.helpTip = I18n.TIP_TEMPLATE_CUSTOM;
        pnll.customTemplateTextbox = pnll.add('edittext', [xxx, yyy, xxx + 440, yyy + 20]); xxx += 450;
        pnll.customTemplateTextButton = pnll.add('button', [xxx, yyy - 2, xxx + 30, yyy + 20]); xxx += 30;
        let rbclick = () => {
            let custom_enable: boolean = pnll.customTemplateRb.value;
            pnll.customTemplateTextbox.enabled = custom_enable;
            pnll.customTemplateTextButton.enabled = custom_enable;
        };
        pnll.autoTemplateRb.onClick = rbclick;
        pnll.noTemplateRb.onClick = rbclick;
        pnll.customTemplateRb.onClick = rbclick;
        rbclick();

        pnll.customTemplateTextButton.onClick = () => {
            try {
                let def: string;
                if (pnll.customTemplateTextbox.text !== "") {
                    def = pnll.customTemplateTextbox.text;
                } else if (this.inputPnl.sourceTextBox.text !== "") {
                    def = this.inputPnl.sourceTextBox.text;
                } else {
                    def = Folder.desktop.path;
                }
                let f = Stdlib.selectFileOpen(I18n.RB_TEMPLATE_CUSTOM, "*.psd;*.tif;*.tiff", def);
                if (f)
                    pnll.customTemplateTextbox.text = f.fsName;
            } catch (e) {
                alert(Stdlib.exceptionMessage(e));
            }
        };
        xx = xOfs;
        yy += 96; // 模板面板 H76 + 20 间距（为底部说明行留白对称腾出空间）

        // text direction
        pnl.textDirLabel = pnl.add('statictext', [xx, yy, xx + 100, yy + 20], I18n.LABEL_TEXT_DIRECTION);
        xx += 110;
        pnl.textDirList = pnl.add('dropdownlist', [xx, yy, xx + 100, yy + 20], I18n.LIST_TEXT_DIT_ITEMS);
        pnl.textDirList.helpTip = I18n.TIP_TEXT_DIRECTION;
        pnl.textDirList.selection = pnl.textDirList.find(I18n.LIST_TEXT_DIT_ITEMS[0]);
        xx = xOfs;
        yy += 34;

        // set font
        {
            pnl.setFontCheckBox = pnl.add('checkbox', [xx, yy, xx + 100, yy + 20], I18n.CHECKBOX_SET_FONT);
            pnl.setFontCheckBox.onClick = () => {
                let value = pnl.setFontCheckBox.value;
                pnl.font.family.enabled = value;
                pnl.font.style.enabled = value;
                pnl.font.fontSize.enabled = value;
            }
            xx += 110;
            pnl.font = pnl.add('group', [xx, yy + 2, xx + 558, yy + 25]);
            this.createFontPanel(pnl.font, undefined, "", 0);
            pnl.font.family.enabled = false;
            pnl.font.style.enabled = false;
            pnl.font.fontSize.enabled = false;
            pnl.font.family.selection = pnl.font.family.find("SimSun");
            xx = xOfs;
            yy += 34;
        }

        // anti-alias (left) | text color (right)
        let colR = 366; // right column start
        pnl.setAntiAliasCheckBox = pnl.add('checkbox', [xx, yy, xx + 100, yy + 20], I18n.CHECKBOX_SET_ANTI_ALIAS);
        pnl.setAntiAliasCheckBox.onClick = () => {
            pnl.antiAliasList.enabled = pnl.setAntiAliasCheckBox.value;
        }
        xx += 105;
        let aaItems = ["犀利", "锐利", "浑厚", "平滑", "无"];
        pnl.antiAliasList = pnl.add('dropdownlist', [xx, yy - 1, xx + 80, yy + 21], aaItems);
        pnl.antiAliasList.enabled = false;
        pnl.antiAliasList.selection = pnl.antiAliasList.items[3]; // 默认“平滑”
        // text color on the right
        pnl.setTextColorCheckBox = pnl.add('checkbox', [colR, yy, colR + 100, yy + 20], I18n.CHECKBOX_SET_TEXT_COLOR);
        pnl.setTextColorCheckBox.onClick = () => {
            pnl.textColorTextBox.enabled = pnl.setTextColorCheckBox.value;
        }
        pnl.textColorTextBox = pnl.add('edittext', [colR + 105, yy, colR + 285, yy + 20]);
        pnl.textColorTextBox.enabled = false;
        pnl.textColorTextBox.text = "#000000";
        xx = xOfs;
        yy += 34;

        // vertical roman (left) | leading (right)
        pnl.verticalRomanCheckBox = pnl.add('checkbox', [xx, yy, xx + 230, yy + 20], I18n.CHECKBOX_VERTICAL_ROMAN);
        pnl.verticalRomanCheckBox.helpTip = I18n.TIP_VERTICAL_ROMAN;
        // leading on the right
        pnl.setTextLeadingCheckBox = pnl.add('checkbox', [colR, yy, colR + 100, yy + 20], I18n.CHECKBOX_SET_LEADING);
        pnl.setTextLeadingCheckBox.helpTip = I18n.TIP_TEXT_LEADING;
        pnl.setTextLeadingCheckBox.onClick = () => {
            pnl.textLeadingTextBox.enabled = pnl.setTextLeadingCheckBox.value;
        }
        let lx = colR + 105;
        pnl.textLeadingTextBox = pnl.add('edittext', [lx, yy, lx + 60, yy + 20]);
        pnl.textLeadingTextBox.helpTip = I18n.TIP_TEXT_LEADING;
        pnl.textLeadingTextBox.enabled = false;
        pnl.textLeadingTextBox.text = "120";
        pnl.add('statictext', [lx + 65, yy, lx + 105, yy + 20], "%");
        xx = xOfs;
        yy += 34;

        // tate-chu-yoko (left) | tsume (right)
        pnl.tateChuYokoCheckBox = pnl.add('checkbox', [xx, yy, xx + 130, yy + 20], I18n.CHECKBOX_TATE_CHU_YOKO);
        pnl.tateChuYokoCheckBox.helpTip = I18n.TIP_TATE_CHU_YOKO;
        pnl.tateChuYokoCheckBox.onClick = () => {
            pnl.tateChuYokoTextBox.enabled = pnl.tateChuYokoCheckBox.value;
        };
        pnl.tateChuYokoTextBox = pnl.add('edittext', [xx + 140, yy, xx + 320, yy + 20]);
        pnl.tateChuYokoTextBox.helpTip = I18n.TIP_TATE_CHU_YOKO;
        pnl.tateChuYokoTextBox.enabled = false;
        // tsume on the right
        pnl.tsumeCheckBox = pnl.add('checkbox', [colR, yy, colR + 90, yy + 20], I18n.CHECKBOX_TSUME);
        pnl.tsumeCheckBox.helpTip = I18n.TIP_TSUME;
        pnl.tsumeCheckBox.onClick = () => {
            let en = pnl.tsumeCheckBox.value;
            pnl.tsumeCharsTextBox.enabled = en;
            pnl.tsumePercentTextBox.enabled = en;
        };
        pnl.tsumeCharsTextBox = pnl.add('edittext', [colR + 95, yy, colR + 175, yy + 20]);
        pnl.tsumeCharsTextBox.helpTip = I18n.TIP_TSUME_CHARS;
        pnl.tsumeCharsTextBox.enabled = false;
        pnl.tsumePercentTextBox = pnl.add('edittext', [colR + 180, yy, colR + 240, yy + 20]);
        pnl.tsumePercentTextBox.helpTip = I18n.TIP_TSUME_PERCENT;
        pnl.tsumePercentTextBox.enabled = false;
        pnl.tsumePercentTextBox.text = "80";
        pnl.add('statictext', [colR + 245, yy, colR + 265, yy + 20], "%");
        xx = xOfs;
        yy += 34;

        // upright chars in vertical text (per-char standard vertical roman alignment)
        pnl.verticalRomanCharsCheckBox = pnl.add('checkbox', [xx, yy, xx + 130, yy + 20], I18n.CHECKBOX_VERTICAL_ROMAN_CHARS);
        pnl.verticalRomanCharsCheckBox.helpTip = I18n.TIP_VERTICAL_ROMAN_CHARS;
        pnl.verticalRomanCharsCheckBox.onClick = () => {
            pnl.verticalRomanCharsTextBox.enabled = pnl.verticalRomanCharsCheckBox.value;
        };
        pnl.verticalRomanCharsTextBox = pnl.add('edittext', [xx + 140, yy, xx + 320, yy + 20]);
        pnl.verticalRomanCharsTextBox.helpTip = I18n.TIP_VERTICAL_ROMAN_CHARS;
        pnl.verticalRomanCharsTextBox.enabled = false;
        pnl.verticalRomanCharsTextBox.text = "?!";
        // kerning = metrics (on the same row, aligned to the right column)
        pnl.kerningMetricsCheckBox = pnl.add('checkbox', [colR, yy, colR + 120, yy + 20], I18n.CHECKBOX_KERNING_METRICS);
        pnl.kerningMetricsCheckBox.helpTip = I18n.TIP_KERNING_METRICS;
        xx = xOfs;
        yy += 40; // 34 + 6：让说明行上下留白对称（上 20 / 下 18，不压 tab 底边框）

        // 比例间距 / 度量标准 分工说明
        let typoHint = pnl.add('statictext', [xOfs, yy, xOfs + 662, yy + 20], I18n.TIP_TYPO_NOTE);
        styleDim(typoHint);

        let opts = this.opts;
        if (opts.docTemplate !== undefined) {
            pnl.docTemplatePnl.autoTemplateRb.value = false;
            pnl.docTemplatePnl.noTemplateRb.value = false;
            pnl.docTemplatePnl.customTemplateRb.value = false;
            switch (opts.docTemplate) {
            case OptionDocTemplate.No:
                pnl.docTemplatePnl.noTemplateRb.value = true;
                break;
            case OptionDocTemplate.Custom:
                pnl.docTemplatePnl.customTemplateRb.value = true;
                pnl.docTemplatePnl.customTemplateTextbox.text = opts.docTemplateCustomPath;
                break;
            case OptionDocTemplate.Auto:
            default:
                pnl.docTemplatePnl.autoTemplateRb.value = true;
                break;
            }
            Emit(pnl.docTemplatePnl.autoTemplateRb.onClick);
        }
        if (opts.textDirection !== undefined) {
            pnl.textDirList.selection = pnl.textDirList.find(I18n.LIST_TEXT_DIT_ITEMS[opts.textDirection]);
        }
        if (opts.font !== undefined) {
            if (opts.font === "") {
                pnl.setFontCheckBox.value = false;
            } else {
                pnl.setFontCheckBox.value = true;
                try {
                    pnl.font.setFont(opts.font, opts.fontSize);
                }
                catch(e) {
                    alert(I18n.ERROR_OPT_FONT_NOT_FOUND + ' ' + opts.font);
                }
            }
            Emit(pnl.setFontCheckBox.onClick);
        }
        if (opts.antiAlias !== undefined && opts.antiAlias !== 0) {
            let isOn = opts.antiAlias > 0;
            let val = Math.abs(opts.antiAlias);
            pnl.setAntiAliasCheckBox.value = isOn;
            let aaIdx: { [key: number]: number } = { 3: 0, 2: 1, 4: 2, 5: 3, 1: 4 };
            let idx = aaIdx[val] || 0;
            pnl.antiAliasList.selection = pnl.antiAliasList.items[idx];
            Emit(pnl.setAntiAliasCheckBox.onClick);
        }
        if (opts.textColor !== undefined && opts.textColor !== "") {
            pnl.setTextColorCheckBox.value = true;
            pnl.textColorTextBox.text = opts.textColor;
            Emit(pnl.setTextColorCheckBox.onClick);
        }
        if (opts.verticalRoman !== undefined && opts.verticalRoman) {
            pnl.verticalRomanCheckBox.value = true;
        }
        if (opts.tateChuYokoPatterns !== undefined && opts.tateChuYokoPatterns !== "") {
            pnl.tateChuYokoCheckBox.value = true;
            pnl.tateChuYokoTextBox.text = opts.tateChuYokoPatterns;
            Emit(pnl.tateChuYokoCheckBox.onClick);
        }
        if (opts.tsumeChars !== undefined && opts.tsumeChars !== "") {
            pnl.tsumeCheckBox.value = true;
            pnl.tsumeCharsTextBox.text = opts.tsumeChars;
            if (opts.tsumePercent !== undefined && opts.tsumePercent !== 0) {
                pnl.tsumePercentTextBox.text = opts.tsumePercent.toString();
            }
            Emit(pnl.tsumeCheckBox.onClick);
        }
        if (opts.verticalRomanChars !== undefined && opts.verticalRomanChars !== "") {
            pnl.verticalRomanCharsCheckBox.value = true;
            pnl.verticalRomanCharsTextBox.text = opts.verticalRomanChars;
            Emit(pnl.verticalRomanCharsCheckBox.onClick);
        }
        if (opts.autoKerningMetrics !== undefined && opts.autoKerningMetrics) {
            pnl.kerningMetricsCheckBox.value = true;
        }
        if (opts.textLeading !== undefined) {
            if (opts.textLeading === 0) {
                pnl.setTextLeadingCheckBox.value = false;
            } else {
                pnl.setTextLeadingCheckBox.value = true;
                pnl.textLeadingTextBox.text = opts.textLeading;
            }
            Emit(pnl.setTextLeadingCheckBox.onClick);
        }
        let getOption = (opts: CustomOptions): CustomOptions  | null => {
            opts.docTemplate =
                pnl.docTemplatePnl.autoTemplateRb.value ? OptionDocTemplate.Auto : (
                    pnl.docTemplatePnl.noTemplateRb.value ? OptionDocTemplate.No : (
                        pnl.docTemplatePnl.customTemplateRb.value ? OptionDocTemplate.Custom : OptionDocTemplate.Auto
                    )
                );
            opts.docTemplateCustomPath = pnl.docTemplatePnl.customTemplateTextbox.text;
            if (pnl.setFontCheckBox.value) {
                let font = pnl.font.getFont()
                opts.font = font.font;
                opts.fontSize = font.size;
            } else {
                opts.font = "";
                opts.fontSize = 0;
            }
            let aaMap: { [key: string]: number } = { "犀利": 3, "锐利": 2, "浑厚": 4, "平滑": 5, "无": 1 };
            let aliasVal = aaMap[pnl.antiAliasList.selection.text] || 3;
            opts.antiAlias = (pnl.setAntiAliasCheckBox.value) ? aliasVal : -aliasVal;
            opts.textColor = (pnl.setTextColorCheckBox.value) ? pnl.textColorTextBox.text : "";
            opts.verticalRoman = pnl.verticalRomanCheckBox.value;
            opts.textLeading = (pnl.setTextLeadingCheckBox.value) ? pnl.textLeadingTextBox.text : 0;
            opts.tateChuYokoPatterns = (pnl.tateChuYokoCheckBox.value) ? pnl.tateChuYokoTextBox.text : "";
            opts.tsumeChars = (pnl.tsumeCheckBox.value) ? pnl.tsumeCharsTextBox.text : "";
            if (pnl.tsumeCheckBox.value && pnl.tsumePercentTextBox.text !== "") {
                let tp = Number(pnl.tsumePercentTextBox.text);
                opts.tsumePercent = isNaN(tp) ? 80 : tp;
            } else {
                opts.tsumePercent = 0;
            }
            opts.verticalRomanChars = (pnl.verticalRomanCharsCheckBox.value) ? pnl.verticalRomanCharsTextBox.text : "";
            opts.autoKerningMetrics = pnl.kerningMetricsCheckBox.value;
            opts.textDirection = <OptionTextDirection> I18n.LIST_TEXT_DIT_ITEMS.indexOf(pnl.textDirList.selection.text);
            return opts;
        }

        return {getOption: getOption};
    }

    private uiAutomationPanel = (pnl: any): PanelDesc => {
        let xOfs = 16, yOfs = 28; // 与格式页顶部对齐（原来是大块空顶）
        let xx = xOfs,  yy = yOfs;
        let filling = false; // 回填期置 true：避免下拉 onChange 误弹"未下载数据"提示
        let ruleFilePath = ""; // 替换规则文件路径（选中后按钮显示文件名，悬停显示完整路径）
        let updateRuleFileBtn = () => {
            if (ruleFilePath === "") {
                pnl.textReplaceFileBtn.text = I18n.BUTTON_RULE_FILE;
                pnl.textReplaceFileBtn.helpTip = I18n.TIP_RULE_FILE;
            } else {
                let name = ruleFilePath;
                let sep = name.lastIndexOf(dirSeparator);
                if (sep >= 0) {
                    name = name.substring(sep + 1);
                }
                // 按钮宽 90px：按半角单位截断（CJK 记 2 单位），前缀省略号
                let units = 0;
                let cut = 0;
                for (let i = name.length - 1; i >= 0; i--) {
                    units += (name.charCodeAt(i) > 255) ? 2 : 1;
                    if (units > 11) {
                        cut = i + 1;
                        break;
                    }
                }
                if (cut > 0) {
                    name = "…" + name.substring(cut);
                }
                pnl.textReplaceFileBtn.text = name;
                pnl.textReplaceFileBtn.helpTip = ruleFilePath;
            }
        };

        pnl.text = I18n.PANEL_AUTOMATION;

        // 文本处理框：文本替换（表达式 + 规则文件）+ 内置转换（全角/半角、简繁）
        // 排版效仿输出页「输出选项」：复选框 + 同行内联控件、两列网格、右缘收口 640
        let textPnl = pnl.add('panel', [16, 28, 678, 142], I18n.PANEL_TEXT_PROCESS); // 底边 142 = 高 114（行 14/46/78 + 下留白 16）

        // 行 1：文本替换 + 表达式 + 规则文件
        pnl.textReplaceCheckBox = textPnl.add('checkbox', [20, 14, 144, 34], I18n.CHECKBOX_TEXT_REPLACE);
        pnl.textReplaceCheckBox.helpTip = I18n.TIP_TEXT_REPLACE;
        pnl.textReplaceCheckBox.onClick = () => {
            pnl.textReplaceTextBox.enabled = pnl.textReplaceCheckBox.value;
        };
        pnl.textReplaceTextBox = textPnl.add('edittext', [152, 14, 542, 34]);
        pnl.textReplaceTextBox.helpTip = I18n.TIP_TEXT_REPLACE;
        // 规则文件（.txt/.yml）：与文本框规则合并生效，同一「源」以文本框为准（文本框规则最后执行）
        pnl.textReplaceFileBtn = textPnl.add('button', [550, 12, 640, 34], I18n.BUTTON_RULE_FILE);
        pnl.textReplaceFileBtn.helpTip = I18n.TIP_RULE_FILE;
        pnl.textReplaceFileBtn.onClick = () => {
            try {
                let f = File.openDialog(I18n.BUTTON_RULE_FILE, "*.txt;*.yml;*.yaml");
                if (f && f.exists) {
                    ruleFilePath = f.fsName;
                    updateRuleFileBtn();
                }
            } catch (e) {
                alert(Stdlib.exceptionMessage(e));
            }
        };

        // 行 2：全角/半角（勾选 + 按类别三态下拉：数字/字母/标点；勾选并在下拉里选方向后才生效）
        pnl.widthConvertCheckBox = textPnl.add('checkbox', [20, 46, 124, 66], I18n.CHECKBOX_WIDTH_CONVERT);
        pnl.widthConvertCheckBox.helpTip = I18n.TIP_WIDTH_CONVERT;
        textPnl.add('statictext', [132, 46, 186, 66], I18n.LABEL_WIDTH_DIGITS);
        pnl.textWidthConvertDigits = textPnl.add('dropdownlist', [188, 46, 294, 66], I18n.LIST_WIDTH_CONVERT_ITEMS);
        pnl.textWidthConvertDigits.helpTip = I18n.TIP_WIDTH_CONVERT;
        pnl.textWidthConvertDigits.selection = pnl.textWidthConvertDigits.items[OptionWidthConvert.Keep];
        textPnl.add('statictext', [305, 46, 359, 66], I18n.LABEL_WIDTH_LETTERS);
        pnl.textWidthConvertLetters = textPnl.add('dropdownlist', [361, 46, 467, 66], I18n.LIST_WIDTH_CONVERT_ITEMS);
        pnl.textWidthConvertLetters.helpTip = I18n.TIP_WIDTH_CONVERT;
        pnl.textWidthConvertLetters.selection = pnl.textWidthConvertLetters.items[OptionWidthConvert.Keep];
        textPnl.add('statictext', [478, 46, 532, 66], I18n.LABEL_WIDTH_SYMBOLS);
        pnl.textWidthConvertSymbols = textPnl.add('dropdownlist', [534, 46, 640, 66], I18n.LIST_WIDTH_CONVERT_ITEMS);
        pnl.textWidthConvertSymbols.helpTip = I18n.TIP_WIDTH_CONVERT;
        pnl.textWidthConvertSymbols.selection = pnl.textWidthConvertSymbols.items[OptionWidthConvert.Keep];

        // 行 3：简繁转换（勾选 + 三态下拉 + 数据…；简繁数据需用户自行下载，脚本不分发字典）
        pnl.hanConvertCheckBox = textPnl.add('checkbox', [20, 78, 140, 98], I18n.CHECKBOX_HAN_CONVERT);
        pnl.hanConvertCheckBox.helpTip = I18n.TIP_HAN_CONVERT;
        pnl.hanConvertList = textPnl.add('dropdownlist', [152, 78, 272, 98], I18n.LIST_HAN_CONVERT_ITEMS);
        pnl.hanConvertList.helpTip = I18n.TIP_HAN_CONVERT;
        pnl.hanConvertList.selection = pnl.hanConvertList.items[OptionHanConvert.Keep];
        pnl.hanDataBtn = textPnl.add('button', [280, 76, 360, 98], I18n.BUTTON_HAN_DATA);
        pnl.hanDataBtn.helpTip = I18n.TIP_HAN_DATA_BTN;
        pnl.hanDataBtn.onClick = () => { this.showHanDataDialog(); };

        // 启用态联动：勾选框只管开关，方向由下拉定（会话内记住上次方向，重新勾选不重置）
        let syncWidthEnable = () => {
            let en = pnl.widthConvertCheckBox.value;
            pnl.textWidthConvertDigits.enabled = en;
            pnl.textWidthConvertLetters.enabled = en;
            pnl.textWidthConvertSymbols.enabled = en;
        };
        let syncHanEnable = () => {
            pnl.hanConvertList.enabled = pnl.hanConvertCheckBox.value;
        };
        let hanNeedData = () => {
            if (filling || !pnl.hanConvertCheckBox.value) {
                return;
            }
            let it = pnl.hanConvertList.selection;
            let dir: number = (it !== null) ? it.index : OptionHanConvert.Keep;
            if (dir === OptionHanConvert.Keep) {
                return; // 「不转换」无数据依赖
            }
            if (!hanConvIsInstalled(dir)) {
                if (confirm(I18n.HAN_NEED_DOWNLOAD_CONFIRM)) {
                    this.showHanDataDialog();
                }
                // 不打断用户操作：勾选/方向保留，导入前 importFiles 还会再拦一次
            }
        };
        pnl.widthConvertCheckBox.onClick = syncWidthEnable;
        pnl.hanConvertCheckBox.onClick = () => {
            syncHanEnable();
            hanNeedData();
        };
        pnl.hanConvertList.onChange = hanNeedData;
        // 两个下拉初始禁用（未勾选）
        syncWidthEnable();
        syncHanEnable();

        xx = xOfs;
        yy = 142 + 30; // 172：执行自动化动作（后续顺延：涂白 208、overlay 子面板 238）

        // run action
        pnl.runActionGroupCheckBox = pnl.add('checkbox', [xx, yy, xx + 250, yy + 20],
            I18n.CHECKBOX_RUN_ACTION);
        pnl.runActionGroupCheckBox.onClick = () => {
            pnl.runActionGroupList.enabled = pnl.runActionGroupCheckBox.value;
        }
        xx += 260;
        let sets = Stdlib.getActionSets();
        let setNames: string[] = [];
        for (let s = 0; s < sets.length; s++) {
            setNames.push(sets[s].name);
        }
        pnl.runActionGroupList = pnl.add('dropdownlist', [xx, yy, xx + 200, yy + 20], setNames);
        if (setNames.length > 0) {
            let findDefault = pnl.runActionGroupList.find("LabelPlusAction");
            pnl.runActionGroupList.selection = (findDefault !== null) ? findDefault : pnl.runActionGroupList.items[0];
        }
        pnl.runActionGroupList.enabled = false;
        let helpBtn = pnl.add('button', [xx + 210, yy - 2, xx + 240, yy + 20], "?");
        helpBtn.onClick = () => {
            alert(I18n.HELP_RUN_ACTION);
        };

        xx = xOfs;
        yy += 36;

        // dialog overlay
        pnl.dialogOverlayCheckBox = pnl.add('checkbox', [xx, yy, xx + 300, yy + 20], I18n.CHECKBOX_DIALOG_OVERLAY);
        pnl.dialogOverlayCheckBox.helpTip = I18n.TIP_DIALOG_OVERLAY;
        pnl.dialogOverlayCheckBox.onClick = () => {
            let enable = pnl.dialogOverlayCheckBox.value;
            pnl.overlayPnl.enabled = enable;
        }

        // pnl
        xx = xOfs;
        yy += 30;
        pnl.overlayPnl = pnl.add('panel', [xx, yy, xx + 662, yy + 100]);

        {
            let xx = xOfs + 6;
            let yy = 8;
            let doPnl = pnl.overlayPnl;

            doPnl.toleranceLabel = doPnl.add('statictext', [xx, yy, xx + 60, yy + 20], I18n.LABEL_DIALOG_OVERLAY_TOLERANCE);
            xx += 65;
            doPnl.toleranceTextBox = doPnl.add('edittext', [xx, yy, xx + 50, yy + 20]);
            doPnl.toleranceTextBox.helpTip = I18n.TIP_OVERLAY_TOLERANCE;
            doPnl.toleranceTextBox.text = "16";


            xx = xOfs + 6;
            yy += 28;
            pnl.overlayPnl.overlayGroupLabel = doPnl.add('statictext', [xx, yy, xx + 420, yy + 22], I18n.LABEL_DIALOG_OVERLAY_GROUP, { multiline: true });
            styleDim(pnl.overlayPnl.overlayGroupLabel);
            yy += 28;

            doPnl.groupTextBox = doPnl.add('edittext', [xx, yy, xx + 400, yy + 20]);
            xx += 405;
            let arr = [""];
            doPnl.addGroupList = doPnl.add('dropdownlist', [xx, yy - 1, xx + 120, yy + 21], arr);
            let func = () => {
                doPnl.groupTextBox.text += "," + doPnl.addGroupList.selection.text;
                doPnl.addGroupList.onChange = undefined;
                doPnl.addGroupList.selection = doPnl.addGroupList.find("");
                doPnl.addGroupList.onChange = func;
            }
            doPnl.addGroupList.onChange = func;

        }

        let opts = this.opts;
        if (opts.textReplace !== undefined || opts.textReplaceEnabled !== undefined) {
            // 兼容旧配置：无 textReplaceEnabled 字段时按表达式是否为空推断
            let replaceEnabled = (opts.textReplaceEnabled !== undefined) ? opts.textReplaceEnabled : (opts.textReplace !== "");
            pnl.textReplaceCheckBox.value = replaceEnabled;
            pnl.textReplaceTextBox.text = (opts.textReplace) ? opts.textReplace : "！？->!?|...->…";
            Emit(pnl.textReplaceCheckBox.onClick);
        }
        if (opts.widthDigits !== undefined || opts.widthLetters !== undefined || opts.widthSymbols !== undefined || opts.widthConvert !== undefined) {
            // 旧版配置（只有整体 widthConvert）迁移：原方向应用到全部三类
            let legacy = (opts.widthConvert !== undefined) ? Number(opts.widthConvert) : OptionWidthConvert.Keep;
            let readWc = (v: any): number => {
                let n = (v !== undefined) ? Number(v) : legacy;
                return (n >= OptionWidthConvert.Keep && n <= OptionWidthConvert.ToFull) ? n : OptionWidthConvert.Keep;
            };
            let wd = readWc(opts.widthDigits);
            let wl = readWc(opts.widthLetters);
            let ws = readWc(opts.widthSymbols);
            filling = true;
            pnl.textWidthConvertDigits.selection = pnl.textWidthConvertDigits.items[wd];
            pnl.textWidthConvertLetters.selection = pnl.textWidthConvertLetters.items[wl];
            pnl.textWidthConvertSymbols.selection = pnl.textWidthConvertSymbols.items[ws];
            pnl.widthConvertCheckBox.value = (wd !== OptionWidthConvert.Keep || wl !== OptionWidthConvert.Keep || ws !== OptionWidthConvert.Keep);
            syncWidthEnable();
            filling = false;
        }
        if (opts.hanConvert !== undefined) {
            let hc = Number(opts.hanConvert);
            let hcOk = (hc >= OptionHanConvert.Keep && hc <= OptionHanConvert.T2S);
            filling = true;
            pnl.hanConvertList.selection = pnl.hanConvertList.items[hcOk ? hc : OptionHanConvert.Keep];
            pnl.hanConvertCheckBox.value = hcOk && (hc !== OptionHanConvert.Keep);
            syncHanEnable();
            filling = false;
        }
        if (opts.textReplaceRuleFile !== undefined && opts.textReplaceRuleFile !== "") {
            ruleFilePath = opts.textReplaceRuleFile;
            updateRuleFileBtn();
        }
        if (opts.actionGroup !== undefined) {
            pnl.runActionGroupCheckBox.value = (opts.actionGroup !== "");
            let item = pnl.runActionGroupList.find(opts.actionGroup);
            if (item !== undefined)
                pnl.runActionGroupList.selection = item;
            Emit(pnl.runActionGroupCheckBox.onClick);
        }
        if (opts.dialogOverlayLabelGroups !== undefined) {
            pnl.dialogOverlayCheckBox.value = (opts.dialogOverlayLabelGroups !== "");
            pnl.overlayPnl.groupTextBox.text = opts.dialogOverlayLabelGroups;
            Emit(pnl.dialogOverlayCheckBox.onClick);
        }
        if (opts.dialogOverlayTolerance !== undefined) {
            pnl.overlayPnl.toleranceTextBox.text = opts.dialogOverlayTolerance.toString();
        }

        let getOption = (opts: CustomOptions): CustomOptions | null => {
            opts.textReplaceEnabled = pnl.textReplaceCheckBox.value;
            opts.textReplace = (pnl.textReplaceCheckBox.value) ? pnl.textReplaceTextBox.text : "";
            // 内置文本转换（全角/半角、简繁）：勾选且下拉选了方向才生效（items 顺序=枚举顺序，索引即枚举值）
            let wcOn = pnl.widthConvertCheckBox.value;
            let readWidth = (dd: any): OptionWidthConvert => {
                let it = dd.selection;
                let idx: number = (it !== null) ? it.index : OptionWidthConvert.Keep;
                return (wcOn && idx >= OptionWidthConvert.ToHalf && idx <= OptionWidthConvert.ToFull)
                    ? <OptionWidthConvert> idx
                    : OptionWidthConvert.Keep;
            };
            opts.widthDigits = readWidth(pnl.textWidthConvertDigits);
            opts.widthLetters = readWidth(pnl.textWidthConvertLetters);
            opts.widthSymbols = readWidth(pnl.textWidthConvertSymbols);
            opts.widthConvert = OptionWidthConvert.Keep; // 旧字段：迁移到 widthDigits/Letters/Symbols 后不再使用
            let hcSel = pnl.hanConvertList.selection;
            let hcIdx: number = (hcSel !== null) ? hcSel.index : OptionHanConvert.Keep;
            opts.hanConvert = (pnl.hanConvertCheckBox.value && hcIdx >= OptionHanConvert.S2T && hcIdx <= OptionHanConvert.T2S)
                ? <OptionHanConvert> hcIdx
                : OptionHanConvert.Keep;
            opts.textReplaceRuleFile = (pnl.textReplaceCheckBox.value) ? ruleFilePath : "";
            if (pnl.runActionGroupCheckBox.value && pnl.runActionGroupList.selection) {
                opts.actionGroup = pnl.runActionGroupList.selection.text;
            }
            opts.dialogOverlayLabelGroups = (pnl.dialogOverlayCheckBox.value)? pnl.overlayPnl.groupTextBox.text : "";
            if (pnl.overlayPnl.toleranceTextBox.text !== "") {
                let tol = Number(pnl.overlayPnl.toleranceTextBox.text);
                opts.dialogOverlayTolerance = isNaN(tol) ? 16 : tol;
            }
            return opts;
        }

        return {getOption: getOption};
    }

    // 帮助 / 关于 对话框：分组面板 + 双列链接行，点击链接用浏览器打开
    private showHelpDialog = () => {
        let WIN_W = 540, WIN_H = 330;
        let X = 16, XR = WIN_W - X;         // 左右内缩 16，与格式页/输出页一致
        let NAME_COL = 300, HOST_COL = 312; // 链接行双列分界（面板内相对坐标）

        /// @ts-ignore
        let dlg = new Window('dialog', I18n.HELP_TITLE, [0, 0, WIN_W, WIN_H]);
        /// @ts-ignore
        dlg.center();

        /// @ts-ignore
        let noteText = dlg.add('statictext', [X, 16, XR, 36], I18n.HELP_NOTE);
        styleBold(noteText);
        /// @ts-ignore
        let hintText = dlg.add('statictext', [X, 44, XR, 64], I18n.HELP_HINT);
        styleDim(hintText);

        // 相关链接：名称（链接蓝）+ 短域名（灰）双列，整行可点，悬停提示完整 URL。
        // 注：CC 对嵌套控件可能重复派发鼠标事件，用时间窗防抖避免打开两次
        /// @ts-ignore
        let linksPnl = dlg.add('panel', [X, 84, XR, 184], I18n.PANEL_HELP_LINKS);
        let lastOpenTime = 0;
        let addLinkRow = (name: string, url: string, y: number) => {
            let open = () => {
                let now = (new Date()).getTime();
                if (now - lastOpenTime < 800) {
                    return;
                }
                lastOpenTime = now;
                openUrl(url);
            };
            let nameText = linksPnl.add('statictext', [16, y, NAME_COL, y + 20], "› " + name);
            nameText.onClick = open;
            nameText.helpTip = url;
            styleLink(nameText);
            let hostText = linksPnl.add('statictext', [HOST_COL, y, 492, y + 20], shortHost(url));
            hostText.onClick = open;
            hostText.helpTip = url;
            styleDim(hostText);
        };
        addLinkRow(I18n.HELP_LINK_DOCS, DOCS_URL, 12);
        addLinkRow(I18n.HELP_LINK_VIDEO, VIDEO_URL, 40);
        addLinkRow(I18n.HELP_LINK_PROJECT, PROJECT_URL, 68);

        // 版本信息：版本号（默认色加粗）+ 状态行（● + 状态消息，左对齐）
        /// @ts-ignore
        let versionPnl = dlg.add('panel', [X, 204, XR, 274], I18n.PANEL_HELP_ABOUT);
        let versionText = versionPnl.add('statictext', [16, 12, 492, 32], I18n.APP_NAME + " " + VERSION);
        styleBold(versionText);

        // 有新版本时点击状态行跳转下载，否则点击重新检查；检测中忽略点击
        let hasNewVersion = false;
        let checking = false;
        let statusText = versionPnl.add('statictext', [16, 37, 492, 57], "");
        let setStatus = (text: string, isNew: boolean) => {
            statusText.text = "● " + text;
            statusText.helpTip = isNew ? RELEASE_URL : I18n.HELP_VERSION_RECHECK_TIP;
            try {
                // 显式指定颜色：ScriptUI 无法把已设置的 pen 还原为系统默认色，
                // 因此各状态都用固定色（灰 / 链接蓝），避免状态切换时颜色残留
                let g = statusText.graphics;
                g.foregroundColor = g.newPen(g.PenType.SOLID_COLOR, isNew ? UI_COLOR.link : UI_COLOR.dim, 1);
            } catch (e) { }
        };
        let runCheck = () => {
            if (checking) {
                return;
            }
            checking = true;
            hasNewVersion = false;
            setStatus(I18n.HELP_VERSION_CHECKING, false);
            /// @ts-ignore
            dlg.update();
            let latest = fetchLatestReleaseTag();
            if (latest === null) {
                setStatus(I18n.HELP_VERSION_FAILED, false);
            } else if (isVersionNewer(latest, VERSION)) {
                hasNewVersion = true;
                setStatus(I18n.HELP_VERSION_NEW + " V" + latest + I18n.HELP_VERSION_CLICK, true);
            } else {
                setStatus(I18n.HELP_VERSION_LATEST, false);
            }
            checking = false;
            /// @ts-ignore
            dlg.update();
        };
        statusText.onClick = () => {
            if (checking) {
                return;
            }
            if (hasNewVersion) {
                openUrl(RELEASE_URL);
            } else {
                runCheck();
            }
        };
        setStatus(I18n.HELP_VERSION_CHECKING, false);

        // 关闭按钮统一为项目规范 90×20，居中；回车等同点击
        let closeBtn = dlg.add('button', [WIN_W / 2 - 45, 294, WIN_W / 2 + 45, 314], I18n.BUTTON_CLOSE);
        closeBtn.onClick = () => { dlg.close(); };
        dlg.defaultElement = closeBtn;

        // 打开对话框时自动检测一次更新
        /// @ts-ignore
        dlg.onShow = runCheck;

        /// @ts-ignore
        dlg.show();
    }

    // 简繁转换数据管理：从 OpenCC 官方仓库下载 / 重新下载 / 删除（数据不随脚本分发）
    private showHanDataDialog = () => {
        let WIN_W = 580, WIN_H = 476;
        let X = 16, XR = WIN_W - X;

        /// @ts-ignore
        let dlg = new Window('dialog', I18n.DLG_HAN_TITLE, [0, 0, WIN_W, WIN_H]);
        /// @ts-ignore
        dlg.center();

        /// @ts-ignore
        let introText = dlg.add('statictext', [X, 12, XR, 36], I18n.HAN_INTRO);
        styleDim(introText);

        /// @ts-ignore
        let dirPanel = dlg.add('panel', [X, 46, XR, 142], I18n.PANEL_HAN_STATUS);
        let lblS2T = dirPanel.add('statictext', [16, 8, 96, 28], I18n.HAN_ROW_S2T);
        let stS2T = dirPanel.add('statictext', [100, 8, 350, 28], "");
        let dlS2T = dirPanel.add('button', [356, 6, 436, 28], I18n.BUTTON_HAN_DOWNLOAD);
        dlS2T.helpTip = I18n.TIP_HAN_DL_BTN;
        let rmS2T = dirPanel.add('button', [444, 6, 524, 28], I18n.BUTTON_HAN_REMOVE);
        rmS2T.helpTip = I18n.TIP_HAN_RM_BTN;
        let lblT2S = dirPanel.add('statictext', [16, 38, 96, 58], I18n.HAN_ROW_T2S);
        let stT2S = dirPanel.add('statictext', [100, 38, 350, 58], "");
        let dlT2S = dirPanel.add('button', [356, 36, 436, 58], I18n.BUTTON_HAN_DOWNLOAD);
        dlT2S.helpTip = I18n.TIP_HAN_DL_BTN;
        let rmT2S = dirPanel.add('button', [444, 36, 524, 58], I18n.BUTTON_HAN_REMOVE);
        rmT2S.helpTip = I18n.TIP_HAN_RM_BTN;

        /// @ts-ignore
        let notePnl = dlg.add('panel', [X, 152, XR, 384], I18n.PANEL_HAN_NOTE);
        /// @ts-ignore
        let noteText = notePnl.add('statictext', [16, 8, 532, 224], I18n.HAN_NOTE, { multiline: true });
        styleDim(noteText);

        let bar: any = null;
        try {
            /// @ts-ignore
            bar = dlg.add('progressbar', [16, 392, 564, 406]); // 默认 value=0, min=0, max=100
        } catch (e) {
            bar = null; // 个别环境不支持 progressbar 时退化为纯文字状态
        }

        /// @ts-ignore
        let statusLine = dlg.add('statictext', [16, 410, 564, 430], "");
        styleDim(statusLine);

        let busy = false;
        let setRows = () => {
            let set = (st: any, dl: any, rm: any, dir: number) => {
                let info = hanConvGetInfo(dir);
                if (info !== null) {
                    st.text = I18n.HAN_STATUS_INSTALLED + " " + HAN_CONV_TAG_DISPLAY + " · " + info.date;
                    st.helpTip = info.nc + " 字 / " + info.np + " 词 · " + Math.round(info.bytes / 1024) + " KB · " + I18n.HAN_SAVED_AT + hanConvDataDir();
                    dl.text = I18n.BUTTON_HAN_REDOWNLOAD;
                    rm.enabled = true;
                } else {
                    st.text = I18n.HAN_STATUS_NOT_INSTALLED;
                    st.helpTip = I18n.HAN_SAVED_AT + hanConvDataDir();
                    dl.text = I18n.BUTTON_HAN_DOWNLOAD;
                    rm.enabled = false;
                }
            };
            set(stS2T, dlS2T, rmS2T, OptionHanConvert.S2T);
            set(stT2S, dlT2S, rmT2S, OptionHanConvert.T2S);
        };

        let setBusy = (b: boolean) => {
            busy = b;
            dlS2T.enabled = rmS2T.enabled = dlT2S.enabled = rmT2S.enabled = !b;
            if (!b) {
                setRows();
            }
        };

        let doInstall = (dir: number) => {
            if (busy) {
                return;
            }
            setBusy(true);
            if (bar) {
                bar.value = 0;
            }
            statusLine.text = "";
            /// @ts-ignore
            dlg.update();

            let err = hanConvInstall(dir,
                (loaded, total) => {
                    if (bar) {
                        bar.value = Math.round(loaded / total * 100);
                    }
                    statusLine.text = I18n.HAN_DL_DOWNLOADING + Math.round(loaded / 1024) + " / " + Math.round(total / 1024) + " KB" + I18n.HAN_DL_CANCEL_HINT;
                    /// @ts-ignore
                    dlg.update();
                },
                (msg) => {
                    statusLine.text = msg + I18n.HAN_DL_CANCEL_HINT;
                    /// @ts-ignore
                    dlg.update();
                },
                () => {
                    // 下载期间 ScriptUI 不派发按钮事件，取消统一走 ESC 轮询（同导入中止机制）
                    try {
                        return ScriptUI.environment.keyboardState["escape"] === true;
                    } catch (e) {
                        return false;
                    }
                });

            if (err === null) {
                statusLine.text = I18n.HAN_DL_DONE + HAN_CONV_TAG_DISPLAY;
            } else {
                statusLine.text = err;
                alert(err, "error", true);
            }
            setBusy(false);
            /// @ts-ignore
            dlg.update();
        };

        let doRemove = (dir: number) => {
            if (busy) {
                return;
            }
            if (confirm(I18n.HAN_REMOVE_CONFIRM)) {
                hanConvRemove(dir);
                setRows();
                statusLine.text = I18n.HAN_REMOVED;
                /// @ts-ignore
                dlg.update();
            }
        };

        dlS2T.onClick = () => { doInstall(OptionHanConvert.S2T); };
        dlT2S.onClick = () => { doInstall(OptionHanConvert.T2S); };
        rmS2T.onClick = () => { doRemove(OptionHanConvert.S2T); };
        rmT2S.onClick = () => { doRemove(OptionHanConvert.T2S); };

        /// @ts-ignore
        let closeBtn = dlg.add('button', [WIN_W / 2 - 45, 440, WIN_W / 2 + 45, 460], I18n.BUTTON_CLOSE);
        closeBtn.onClick = () => { dlg.close(); };
        /// @ts-ignore
        dlg.defaultElement = closeBtn;

        /// @ts-ignore
        dlg.onShow = setRows;
        /// @ts-ignore
        dlg.show();
    }

    private allPanelEnable = (enable: boolean) => {
        this.inputPnl.enabled = enable;
        this.outputPnl.enabled = enable;
        this.stylePnl.enabled = enable;
        this.automationPnl.enabled = enable;
    }

    public mainPannel = (pnl: any) => {
        let xOfs = 14, yOfs = 0;
        let xx = xOfs,  yy = yOfs;
        let ret: PanelDesc;

        this.optPickers = [];

        // lp text select
        ret = this.uiLpTextSelect(pnl);
        this.addToPickerList(ret.getOption);
        yy += 40;
        yOfs = yy;

        // setting save/load buttons (below the lp-text row)
        {
            let win = GenericUI.getWindow(pnl);
            let fileMask = "INI Files: *.ini, All Files: *.*";
            let defFile = DEFAULT_INI_PATH;
            let bx = 426;
            let by = 11;
            let bw = 70;
            let gap = 8;
            let loadBtn = pnl.add('button', [bx, by, bx + bw, by + 20], I18n.BUTTON_LOAD);
            let saveBtn = pnl.add('button', [bx + bw + gap, by, bx + bw * 2 + gap, by + 20], I18n.BUTTON_SAVE);
            let resetBtn = pnl.add('button', [bx + (bw + gap) * 2, by, bx + bw * 3 + gap * 2, by + 20], I18n.BUTTON_RESET);
            loadBtn.onClick = () => {
                let sel = Stdlib.createFileSelect(fileMask);
                if (isMac()) {
                    sel = undefined;
                }
                let f = Stdlib.selectFileOpen("Read Setting", sel, defFile);
                if (f) {
                    this.opts = readIni(f);
                    win.close(4);
                }
            };
            saveBtn.onClick = () => {
                let sel = Stdlib.createFileSelect(fileMask);
                if (isMac()) {
                    sel = undefined;
                }
                let f = Stdlib.selectFileSave("Save Setting", sel, defFile);
                if (f) {
                    let mgr = win.mgr;
                    let res = mgr.validatePanel(win.appPnl, win.ini, true);
                    if (typeof (res) !== 'boolean') {
                        writeIni(f, res);
                    }
                }
            };
            resetBtn.onClick = () => {
                this.opts = new CustomOptions();
                this.lpFile = null;
                win.close(4);
            };
        }

        // panes as tabs
        let tabs = pnl.add('tabbedpanel', [14, 44, 726, 452]);
        let tabInput = tabs.add('tab', [6, 26, 706, 398], I18n.PANEL_INPUT);
        let tabOutput = tabs.add('tab', [6, 26, 706, 398], I18n.PANEL_OUTPUT);
        let tabStyle = tabs.add('tab', [6, 26, 706, 398], I18n.PANEL_STYLE);
        let tabAutomation = tabs.add('tab', [6, 26, 706, 398], I18n.PANEL_AUTOMATION);

        this.inputPnl = tabInput;
        ret = this.uiInputPanel(this.inputPnl);
        this.addToPickerList(ret.getOption);

        this.outputPnl = tabOutput;
        ret = this.uiOutputPanel(this.outputPnl);
        this.addToPickerList(ret.getOption);

        this.stylePnl = tabStyle;
        ret = this.uiStylePanel(this.stylePnl);
        this.addToPickerList(ret.getOption);

        this.automationPnl = tabAutomation;
        ret = this.uiAutomationPanel(this.automationPnl);
        this.addToPickerList(ret.getOption);

        // cancel hint (centered by tight bounds + justify fallback)
        let escHint = pnl.add('statictext', [297, 456, 463, 474], I18n.HINT_ESC_STOP);
        styleDim(escHint);
        try { escHint.justify = "center"; } catch (e) { }

        // help / about (in the top toolbar row)
        let helpBtn = pnl.add('button', [660, 11, 730, 31], I18n.BUTTON_HELP);
        helpBtn.onClick = () => { this.showHelpDialog(); };

        this.allPanelEnable(this.lpFile != null);
        return pnl;
    }

    private getCustomOptions = (toFile: boolean): CustomOptions | null => {
        let new_opts = new CustomOptions();
        for (let i = 0; i < this.optPickers.length; i++) {
            let ret = this.optPickers[i](new_opts, toFile);
            if (ret === null) {
                return null
            }
            new_opts = ret;
        }
        return new_opts;
    }

    

    createPanel(pnl: any, ini: never) {
        this.mainPannel(pnl);
        this.moveWindow(100, 100);
    }

    // validate user panel, generate CustomOptions
    // tofile: if it is saving config to file
    validatePanel(pnl: any, ini: any, tofile: boolean) :CustomOptions | boolean {
        let opts = this.getCustomOptions(tofile);
        if (opts === null) {
            return true; // continue, will not close the indow
        }

        // check image source exsits
        for (let i = 0; i < opts.imageSelected.length; i++) {
            let item = opts.imageSelected[i].matched_file;
            let file_name = item.substring(0, item.lastIndexOf('.'));
            let path = opts.source + dirSeparator + file_name;
            
            let is_exist : boolean = false;
            for(let j = 0; j < image_suffix_list.length; j++) {
                let new_path = path + image_suffix_list[j];
                if(FileIsExists(new_path)) {
                    is_exist = true;
                    break;
                }
            }
            if (!is_exist) {
                alert(I18n.ERROR_HAVE_NO_MATCH_IMG, 'error', true);
                Emit(this.inputPnl.checkSourceMatchButton.onClick);
                return true; // continue, will not close the indow
            }
        }

        return opts; // go process()
    };

    process(opts: CustomOptions, doc: any)
    {
        let result = false;

        try {
            writeIni(DEFAULT_INI_PATH, opts); // auto save ini
            result = importFiles(opts);
        } catch (e) {
            log_err('All log:');
            log_err(alllog);
            log_err('Unexpected Error:');
            log_err(Stdlib.exceptionMessage(e));
        }
        if (result && (errlog == "")) {
            alert(I18n.COMPLETE);
            return;
        }
        else if (result && (errlog != "")) {
            alert(I18n.COMPLETE_WITH_ERROR, "error", true);
        }
        else if (!result) {
            alert(I18n.COMPLETE_FAILED, "error", true);
        }

        var logwin = new LogWindow('Error');
        logwin.append(errlog);
        logwin.show();
    }
}

function writeIni (iniFile: string, ini: CustomOptions) {
    if (!ini || !iniFile) {
        return;
    }
    let file = GenericUI.iniFileToFile(iniFile);

    if (!file) {
        throw new Error("Bad ini file specified: \"" + iniFile + "\".");
    }

    if (file.open("w", "TEXT", "????")) {
        file.lineFeed = "unix";
        file.encoding = 'UTF-8';
        let str = jamJSON.stringify(ini, "\n");
        file.write(str);
        file.close();
    }
    return ini;
};

function readIni(iniFile: string): CustomOptions {
    let ini = new CustomOptions();
    let file = GenericUI.iniFileToFile(iniFile);

    if (!file) {
        throw new Error("Bad ini file specified: \"" + iniFile + "\".");
    }
    if (file.exists && file.open("r", "TEXT", "????")) {
        file.lineFeed = "unix";
        file.encoding = 'UTF-8';
        let str = file.read();
        ini = jamJSON.parse(str);
        file.close();
    }

    return ini;
};

// get text/index info from listbox ojbect
function getSelectedItemsText(listBox: any): { text: string, index: number }[]
{
    let item_list = new Array();
    for (let i = 0; i < listBox.children.length; i++) {
        let item = listBox.children[i];
        if (item.selected) {
            item_list.push({ text: item.text, index: item.index });
        }
    }
    return item_list;
}

let ui = new LabelPlusInput();
ui.exec();

} // namespace LabelPlus
