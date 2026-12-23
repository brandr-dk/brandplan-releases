// Skjul konsolvindue på Windows i release
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    brandr_brandplan_lib::run()
}
