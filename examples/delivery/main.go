package main

import (
	"fmt"
	"net/http"
	"os"
	"strings"
)

func main() {
	v, _ := os.ReadFile("/version")
	version := strings.TrimSpace(string(v))
	if len(os.Args) > 1 {
		if version == "bad" {
			os.Exit(1)
		}
		return
	}
	fmt.Println("ready", version)
	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		fmt.Println("flow", version, r.URL.Path)
		if r.URL.Path == "/error" && version == "v4" {
			w.WriteHeader(500)
		}
		fmt.Fprintln(w, version)
	})
	panic(http.ListenAndServe(":8080", nil))
}
